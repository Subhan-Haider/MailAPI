import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDashboardSession } from "@/lib/dashboard-guard";
import { prisma } from "@/lib/prisma";
import { processEmailQueue } from "@/lib/queue/worker";

export async function GET(req: Request) {
  const guard = await requireDashboardSession();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const search = url.searchParams.get("search")?.trim() || "";
  const applicationId = url.searchParams.get("applicationId") || undefined;
  const page = Math.max(parseInt(url.searchParams.get("page") || "1", 10) || 1, 1);
  const pageSize = 20;

  const where = {
    ...(status ? { status } : {}),
    ...(applicationId ? { applicationId } : {}),
    ...(search
      ? {
          OR: [
            { subject: { contains: search } },
            { toEmails: { contains: search } },
            { fromEmail: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, logs, activityLogs] = await Promise.all([
    prisma.emailLog.count({ where }),
    prisma.emailLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: pageSize,
      skip: (page - 1) * pageSize,
      select: {
        id: true,
        fromEmail: true,
        toEmails: true,
        ccEmails: true,
        bccEmails: true,
        subject: true,
        status: true,
        smtpAccepted: true,
        smtpMessageId: true,
        smtpResponse: true,
        errorMessage: true,
        scheduledAt: true,
        sentAt: true,
        retryCount: true,
        maxRetries: true,
        nextRetryAt: true,
        durationMs: true,
        createdAt: true,
        application: { select: { id: true, name: true } },
        smtpAccount: { select: { id: true, name: true, senderEmail: true } },
      },
    }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        application: { select: { name: true } },
      },
    }),
  ]);

  return NextResponse.json({
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    logs: logs.map((l) => ({
      ...l,
      to: JSON.parse(l.toEmails) as string[],
      toEmails: undefined,
    })),
    activityLogs,
  });
}

const logActionSchema = z.object({
  action: z.enum(["retry", "cancel", "process_queue"]),
  id: z.string().optional(),
});

export async function POST(req: Request) {
  const guard = await requireDashboardSession(req);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = logActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  if (parsed.data.action === "process_queue") {
    const result = await processEmailQueue();
    return NextResponse.json({ success: true, ...result });
  }

  if (!parsed.data.id) {
    return NextResponse.json({ error: "Email log ID required" }, { status: 400 });
  }

  if (parsed.data.action === "retry") {
    await prisma.emailLog.update({
      where: { id: parsed.data.id },
      data: {
        status: "retrying",
        nextRetryAt: new Date(),
        lockedAt: null,
      },
    });
    const result = await processEmailQueue(5);
    return NextResponse.json({ success: true, ...result });
  }

  await prisma.emailLog.updateMany({
    where: { id: parsed.data.id, status: { in: ["queued", "retrying"] } },
    data: { status: "cancelled", lockedAt: null },
  });
  return NextResponse.json({ success: true });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDashboardSession } from "@/lib/dashboard-guard";
import { prisma } from "@/lib/prisma";
import { getAuthorizedEmails, isHttpsRequired } from "@/lib/env";
import { processEmailQueue } from "@/lib/queue/worker";

export async function GET() {
  const guard = await requireDashboardSession();
  if (!guard.ok) return guard.response;

  const [pendingJobs, failedJobs] = await Promise.all([
    prisma.emailLog.count({ where: { status: { in: ["queued", "retrying"] } } }),
    prisma.emailLog.count({ where: { status: "failed" } }),
  ]);

  return NextResponse.json({
    user: guard.user,
    security: {
      authorizedEmails: getAuthorizedEmails(),
      requireHttps: isHttpsRequired(),
      nodeEnv: process.env.NODE_ENV || "development",
      smtpEnvEnabled: process.env.SMTP_ENABLED === "true",
      smtpEnvHost: process.env.SMTP_HOST || "",
      smtpEnvFrom: process.env.SMTP_FROM || "",
    },
    queue: {
      pendingJobs,
      failedJobs,
    },
  });
}

const settingsActionSchema = z.object({
  action: z.literal("process_queue"),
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

  const parsed = settingsActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const result = await processEmailQueue();
  return NextResponse.json({ success: true, ...result });
}

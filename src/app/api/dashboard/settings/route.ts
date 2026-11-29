import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDashboardSession } from "@/lib/dashboard-guard";
import { prisma } from "@/lib/prisma";
import { getAuthorizedEmails, isHttpsRequired } from "@/lib/env";
import { processEmailQueue } from "@/lib/queue/worker";
import { isCorsEnabled, setCorsEnabled } from "@/lib/cors";

export async function GET() {
  const guard = await requireDashboardSession();
  if (!guard.ok) return guard.response;

  const [pendingJobs, failedJobs, corsEnabled] = await Promise.all([
    prisma.emailLog.count({ where: { status: { in: ["queued", "retrying"] } } }),
    prisma.emailLog.count({ where: { status: "failed" } }),
    isCorsEnabled(),
  ]);

  return NextResponse.json({
    user: guard.user,
    security: {
      authorizedEmails: getAuthorizedEmails(),
      requireHttps: isHttpsRequired(),
      corsEnabled,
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

const settingsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("process_queue"),
  }),
  z.object({
    action: z.literal("toggle_cors"),
    enabled: z.boolean(),
  }),
]);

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

  if (parsed.data.action === "toggle_cors") {
    await setCorsEnabled(parsed.data.enabled);
    return NextResponse.json({ success: true, corsEnabled: parsed.data.enabled });
  }

  const result = await processEmailQueue();
  return NextResponse.json({ success: true, ...result });
}

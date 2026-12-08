import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDashboardSession } from "@/lib/dashboard-guard";
import { prisma } from "@/lib/prisma";
import { resolveSmtpAccountForApp, sendViaSmtp, type SmtpAttachment } from "@/lib/smtp/provider";
import { renderTemplateString } from "@/lib/templates/render";
import { findBlockedRecipients } from "@/lib/blocklist";
import { processEmailQueue, startBackgroundWorker } from "@/lib/queue/worker";

export async function GET() {
  const guard = await requireDashboardSession();
  if (!guard.ok) return guard.response;

  const [smtpAccounts, templates, applications] = await Promise.all([
    prisma.smtpAccount.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        senderEmail: true,
        senderName: true,
        dailyLimit: true,
        isDefault: true,
      },
    }),
    prisma.emailTemplate.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        category: true,
        subject: true,
        htmlContent: true,
        textContent: true,
        variables: true,
      },
    }),
    prisma.application.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return NextResponse.json({
    smtpAccounts,
    templates: templates.map((t) => ({
      ...t,
      variables: (() => {
        try {
          return JSON.parse(t.variables) as string[];
        } catch {
          return [];
        }
      })(),
    })),
    applications,
  });
}

const attachmentSchema = z.object({
  filename: z.string().min(1).max(255),
  content: z.string().max(5_000_000).optional(),
  encoding: z.enum(["base64", "utf-8"]).optional(),
  contentType: z.string().max(120).optional(),
});

const bulkRecipientSchema = z.object({
  to: z.string().email(),
  variables: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

const sendDashboardSchema = z.object({
  mode: z.enum(["single", "bulk"]),
  smtpAccountId: z.string().optional(),
  applicationId: z.string().optional(),
  to: z.array(z.string().email()).optional(),
  cc: z.array(z.string().email()).optional(),
  bcc: z.array(z.string().email()).optional(),
  replyTo: z.string().email().optional(),
  recipients: z.array(bulkRecipientSchema).max(500).optional(),
  subject: z.string().min(1).max(998),
  html: z.string().max(500_000).optional(),
  text: z.string().max(500_000).optional(),
  variables: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  attachments: z.array(attachmentSchema).max(10).optional(),
  scheduledAt: z.string().datetime().optional(),
});

export async function POST(req: Request) {
  const guard = await requireDashboardSession(req);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = sendDashboardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!data.html && !data.text) {
    return NextResponse.json(
      { error: "Provide HTML or plain text email content." },
      { status: 400 }
    );
  }

  const globalVars = data.variables || {};
  const attachments: SmtpAttachment[] | undefined = data.attachments?.map((a) => ({
    filename: a.filename,
    content: a.content,
    encoding: a.encoding || "base64",
    contentType: a.contentType,
  }));

  const scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
  const isScheduledFuture = scheduledAt && scheduledAt.getTime() > Date.now() + 5_000;
  const requestedSmtpId = data.smtpAccountId?.trim() || null;
  const applicationId = data.applicationId?.trim() || null;

  const account = await resolveSmtpAccountForApp(requestedSmtpId);
  if (!account) {
    return NextResponse.json(
      { error: "No active SMTP account found. Add or enable one in SMTP Accounts." },
      { status: 400 }
    );
  }

  if (data.mode === "single") {
    const toList = data.to || [];
    if (toList.length === 0) {
      return NextResponse.json({ error: "Enter at least one recipient email." }, { status: 400 });
    }

    const allAddresses = [...toList, ...(data.cc || []), ...(data.bcc || [])];
    const blocked = await findBlockedRecipients(allAddresses);
    if (blocked.length > 0) {
      return NextResponse.json(
        { error: `Recipient(s) on blocklist: ${blocked.join(", ")}` },
        { status: 400 }
      );
    }

    const renderedSubject = renderTemplateString(data.subject, globalVars, false);
    const renderedHtml = data.html ? renderTemplateString(data.html, globalVars, true) : undefined;
    const renderedText = data.text ? renderTemplateString(data.text, globalVars, false) : undefined;

    if (isScheduledFuture) {
      const log = await prisma.emailLog.create({
        data: {
          applicationId,
          smtpAccountId: requestedSmtpId,
          fromEmail: account.senderEmail,
          fromName: account.senderName || null,
          toEmails: JSON.stringify(toList),
          ccEmails: data.cc?.length ? JSON.stringify(data.cc) : null,
          bccEmails: data.bcc?.length ? JSON.stringify(data.bcc) : null,
          replyTo: data.replyTo || null,
          subject: renderedSubject,
          htmlContent: renderedHtml || null,
          textContent: renderedText || null,
          attachmentsJson: attachments?.length ? JSON.stringify(attachments) : null,
          status: "queued",
          scheduledAt,
        },
      });
      startBackgroundWorker();
      return NextResponse.json({
        success: true,
        queued: 1,
        sent: 0,
        emailLogId: log.id,
      });
    }

    const startedAt = Date.now();
    const sendRes = await sendViaSmtp(account, {
      to: toList,
      cc: data.cc,
      bcc: data.bcc,
      replyTo: data.replyTo,
      subject: renderedSubject,
      html: renderedHtml,
      text: renderedText,
      attachments,
    });
    const durationMs = Date.now() - startedAt;

    const log = await prisma.emailLog.create({
      data: {
        applicationId,
        smtpAccountId: account.id,
        fromEmail: account.senderEmail,
        fromName: account.senderName || null,
        toEmails: JSON.stringify(toList),
        ccEmails: data.cc?.length ? JSON.stringify(data.cc) : null,
        bccEmails: data.bcc?.length ? JSON.stringify(data.bcc) : null,
        replyTo: data.replyTo || null,
        subject: renderedSubject,
        htmlContent: renderedHtml || null,
        textContent: renderedText || null,
        status: sendRes.accepted ? "accepted" : "failed",
        smtpAccepted: sendRes.accepted,
        smtpMessageId: sendRes.messageId || null,
        smtpResponse: sendRes.response || null,
        errorMessage: sendRes.error || null,
        durationMs,
        sentAt: sendRes.accepted ? new Date() : null,
      },
    });

    if (!sendRes.accepted) {
      return NextResponse.json(
        { error: sendRes.error || "SMTP rejected email", emailLogId: log.id },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      sent: 1,
      queued: 0,
      emailLogId: log.id,
      messageId: sendRes.messageId,
    });
  }

  // Bulk mode
  const recipients = data.recipients || [];
  if (recipients.length === 0) {
    return NextResponse.json({ error: "Add at least one recipient for bulk send." }, { status: 400 });
  }

  const uniqueEmails = Array.from(new Set(recipients.map((r) => r.to.toLowerCase())));
  const blockedSet = new Set(await findBlockedRecipients(uniqueEmails));
  const attachmentsJson = attachments?.length ? JSON.stringify(attachments) : null;

  const jobsToCreate = recipients
    .filter((r) => !blockedSet.has(r.to.toLowerCase()))
    .map((r) => {
      const mergedVars = { ...globalVars, ...(r.variables || {}) };
      return {
        applicationId,
        smtpAccountId: requestedSmtpId,
        fromEmail: account.senderEmail,
        fromName: account.senderName || null,
        toEmails: JSON.stringify([r.to]),
        replyTo: data.replyTo || null,
        subject: renderTemplateString(data.subject, mergedVars, false),
        htmlContent: data.html ? renderTemplateString(data.html, mergedVars, true) : null,
        textContent: data.text ? renderTemplateString(data.text, mergedVars, false) : null,
        attachmentsJson,
        status: "queued",
        scheduledAt: isScheduledFuture ? scheduledAt : null,
      };
    });

  if (jobsToCreate.length === 0) {
    return NextResponse.json(
      { error: "All recipients are on the blocklist.", skippedBlocked: blockedSet.size },
      { status: 400 }
    );
  }

  await prisma.emailLog.createMany({ data: jobsToCreate });
  startBackgroundWorker();

  if (!isScheduledFuture) {
    processEmailQueue().catch(() => {});
  }

  return NextResponse.json({
    success: true,
    queued: jobsToCreate.length,
    skippedBlocked: recipients.length - jobsToCreate.length,
    scheduled: Boolean(isScheduledFuture),
  });
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Send,
  Users,
  User,
  Sparkles,
  FileCode2,
  PenLine,
  Upload,
  Paperclip,
  X,
  Eye,
  CalendarClock,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers";
import { EMAIL_THEME_PRESETS } from "@/lib/templates/themes";
import { extractTemplateVariables, renderTemplateString } from "@/lib/templates/variables";

interface SmtpOption {
  id: string;
  name: string;
  senderEmail: string;
  dailyLimit: number;
  isDefault: boolean;
}

interface SavedTemplate {
  id: string;
  name: string;
  slug: string;
  category: string;
  subject: string;
  htmlContent: string;
  textContent: string | null;
  variables: string[];
}

interface AppOption {
  id: string;
  name: string;
}

interface BulkRecipient {
  to: string;
  variables: Record<string, string>;
}

interface AttachmentFile {
  filename: string;
  content: string;
  encoding: "base64";
  contentType: string;
}

function parseEmailList(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
}

function parseBulkInput(raw: string): BulkRecipient[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // Try JSON array first
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const out: BulkRecipient[] = [];
        for (const item of parsed) {
          if (typeof item === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.trim())) {
            out.push({ to: item.trim(), variables: {} });
          } else if (item && typeof item === "object") {
            const email = String(item.to || item.email || "").trim();
            if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              const vars: Record<string, string> = {};
              const rawVars = item.variables && typeof item.variables === "object" ? item.variables : item;
              for (const [k, v] of Object.entries(rawVars as Record<string, unknown>)) {
                if (k !== "to" && k !== "email" && v !== undefined && v !== null) {
                  vars[k] = String(v);
                }
              }
              out.push({ to: email, variables: vars });
            }
          }
        }
        return out;
      }
    } catch {
      // fall through to CSV / line parser
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Check if first line is a CSV header containing "email" or "to"
  const firstCols = lines[0].split(",").map((c) => c.trim().toLowerCase());
  const emailColIdx = firstCols.findIndex((c) => c === "email" || c === "to" || c === "recipient");
  if (lines.length > 1 && lines[0].includes(",") && emailColIdx !== -1) {
    const headers = lines[0].split(",").map((c) => c.trim());
    const results: BulkRecipient[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const email = cols[emailColIdx] || "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
      const vars: Record<string, string> = {};
      headers.forEach((h, idx) => {
        if (idx !== emailColIdx && h && cols[idx] !== undefined) {
          vars[h] = cols[idx];
        }
      });
      results.push({ to: email, variables: vars });
    }
    return results;
  }

  // Plain newline/comma-separated emails
  return parseEmailList(trimmed).map((email) => ({ to: email, variables: {} }));
}

export default function SendEmailPage() {
  const { toast } = useToast();
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  const [smtpAccounts, setSmtpAccounts] = useState<SmtpOption[]>([]);
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [applications, setApplications] = useState<AppOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [sourceTab, setSourceTab] = useState<"custom" | "theme" | "saved">("theme");
  const [selectedThemeId, setSelectedThemeId] = useState<string>(EMAIL_THEME_PRESETS[0].id);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const [smtpAccountId, setSmtpAccountId] = useState("");
  const [applicationId, setApplicationId] = useState("");

  // Single recipients
  const [toSingle, setToSingle] = useState("");
  const [ccSingle, setCcSingle] = useState("");
  const [bccSingle, setBccSingle] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [showAdvancedRecipients, setShowAdvancedRecipients] = useState(false);

  // Bulk recipients
  const [bulkRaw, setBulkRaw] = useState("");

  // Content
  const [subject, setSubject] = useState(EMAIL_THEME_PRESETS[0].subject);
  const [htmlContent, setHtmlContent] = useState(EMAIL_THEME_PRESETS[0].htmlContent);
  const [textContent, setTextContent] = useState(EMAIL_THEME_PRESETS[0].textContent);
  const [editorTab, setEditorTab] = useState<"html" | "text">("html");
  const [variables, setVariables] = useState<Record<string, string>>({
    company_name: "Mailhub",
    name: "there",
    cta_url: "https://example.com",
  });

  const [scheduledAt, setScheduledAt] = useState("");
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/dashboard/send");
        if (res.ok) {
          const json = await res.json();
          setSmtpAccounts(json.smtpAccounts || []);
          setTemplates(json.templates || []);
          setApplications(json.applications || []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const parsedBulk = useMemo(() => parseBulkInput(bulkRaw), [bulkRaw]);

  const detectedVars = useMemo(() => {
    const all = [
      ...extractTemplateVariables(subject),
      ...extractTemplateVariables(htmlContent),
      ...extractTemplateVariables(textContent),
    ];
    return Array.from(new Set(all));
  }, [subject, htmlContent, textContent]);

  const previewVars = useMemo(() => {
    if (mode === "bulk" && parsedBulk[0]) {
      return { ...variables, ...parsedBulk[0].variables };
    }
    return variables;
  }, [mode, parsedBulk, variables]);

  const previewSubject = useMemo(
    () => renderTemplateString(subject, previewVars, false),
    [subject, previewVars]
  );

  const previewHtml = useMemo(
    () => renderTemplateString(htmlContent, previewVars, true),
    [htmlContent, previewVars]
  );

  const applyThemePreset = (id: string) => {
    const preset = EMAIL_THEME_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setSelectedThemeId(id);
    setSubject(preset.subject);
    setHtmlContent(preset.htmlContent);
    setTextContent(preset.textContent);
  };

  const applySavedTemplate = (id: string) => {
    setSelectedTemplateId(id);
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return;
    setSubject(tpl.subject);
    setHtmlContent(tpl.htmlContent);
    setTextContent(tpl.textContent || "");
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBulkRaw(text);
    if (csvInputRef.current) csvInputRef.current.value = "";
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const next: AttachmentFile[] = [];
    for (const file of files.slice(0, 10 - attachments.length)) {
      if (file.size > 3.5 * 1024 * 1024) {
        toast({
          title: "Attachment too large",
          description: `${file.name} exceeds 3.5 MB limit.`,
          variant: "error",
        });
        continue;
      }
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          resolve(result.includes(",") ? result.split(",")[1] : result);
        };
        reader.readAsDataURL(file);
      });
      next.push({
        filename: file.name,
        content: base64,
        encoding: "base64",
        contentType: file.type || "application/octet-stream",
      });
    }
    setAttachments((prev) => [...prev, ...next]);
    if (attachInputRef.current) attachInputRef.current.value = "";
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!subject.trim()) {
      toast({ title: "Subject is required", variant: "error" });
      return;
    }

    if (mode === "single") {
      const toList = parseEmailList(toSingle);
      if (toList.length === 0) {
        toast({ title: "Enter at least one valid recipient email", variant: "error" });
        return;
      }
    } else if (parsedBulk.length === 0) {
      toast({ title: "Add at least one valid recipient for bulk send", variant: "error" });
      return;
    }

    setSending(true);
    try {
      const payload = {
        mode,
        smtpAccountId: smtpAccountId || undefined,
        applicationId: applicationId || undefined,
        to: mode === "single" ? parseEmailList(toSingle) : undefined,
        cc: mode === "single" ? parseEmailList(ccSingle) : undefined,
        bcc: mode === "single" ? parseEmailList(bccSingle) : undefined,
        replyTo: replyTo.trim() || undefined,
        recipients: mode === "bulk" ? parsedBulk : undefined,
        subject,
        html: htmlContent.trim() || undefined,
        text: textContent.trim() || undefined,
        variables,
        attachments: attachments.length ? attachments : undefined,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      };

      const res = await fetch("/api/dashboard/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok) {
        toast({
          title: "Send failed",
          description: result.error || `HTTP ${res.status}`,
          variant: "error",
        });
        return;
      }

      if (result.queued > 0) {
        toast({
          title: result.scheduled ? "Email campaign scheduled" : "Bulk emails queued",
          description: `Queued ${result.queued} email(s)${result.skippedBlocked ? ` (${result.skippedBlocked} blocked skipped)` : ""}.`,
          variant: "success",
        });
      } else {
        toast({
          title: "Email sent",
          description: "Accepted by SMTP server and logged in Email Logs.",
          variant: "success",
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Compose email</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Write, preview, and send your email.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/dashboard/logs">
            <Button variant="outline" size="sm">Email history</Button>
          </Link>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-1 gap-1">
        <button
          type="button"
          aria-pressed={mode === "single"}
          onClick={() => setMode("single")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            mode === "single"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Single email
        </button>
        <button
          type="button"
          aria-pressed={mode === "bulk"}
          onClick={() => setMode("bulk")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            mode === "bulk"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Bulk email
        </button>
      </div>

      <form onSubmit={handleSend} className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Left: Composer */}
        <div className="min-w-0 space-y-4">
          {/* Recipients & Delivery Settings */}
          <Card className="space-y-4 rounded-2xl p-4 sm:p-5">
            <h2 className="text-sm font-semibold">Recipients</h2>

            {mode === "single" ? (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between">
                    <Label>To (comma-separated for multiple)</Label>
                    <button
                      type="button"
                      aria-expanded={showAdvancedRecipients}
                      onClick={() => setShowAdvancedRecipients((v) => !v)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {showAdvancedRecipients ? "Hide CC / BCC / Reply-To" : "+ CC / BCC / Reply-To"}
                    </button>
                  </div>
                  <Input
                    placeholder="user@example.com, team@example.com"
                    value={toSingle}
                    onChange={(e) => setToSingle(e.target.value)}
                  />
                </div>
                {showAdvancedRecipients && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <Label>CC</Label>
                      <Input
                        placeholder="cc@example.com"
                        value={ccSingle}
                        onChange={(e) => setCcSingle(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>BCC</Label>
                      <Input
                        placeholder="bcc@example.com"
                        value={bccSingle}
                        onChange={(e) => setBccSingle(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Reply-To</Label>
                      <Input
                        type="email"
                        placeholder="reply@example.com"
                        value={replyTo}
                        onChange={(e) => setReplyTo(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>
                    {parsedBulk.length} recipients / 500 max
                  </Label>
                  <div>
                    <input
                      ref={csvInputRef}
                      type="file"
                      accept=".csv,.txt,.json"
                      className="hidden"
                      onChange={handleCsvUpload}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => csvInputRef.current?.click()}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import CSV / TXT / JSON
                    </Button>
                  </div>
                </div>
                <Textarea
                  rows={5}
                  placeholder={
                    "Paste emails one per line, OR CSV with headers:\nemail,name,company_name\nalice@example.com,Alice,Acme\nbob@example.com,Bob,Beta"
                  }
                  value={bulkRaw}
                  onChange={(e) => setBulkRaw(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            )}
            <details className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <summary className="cursor-pointer text-sm font-medium text-zinc-600 dark:text-zinc-300">Delivery settings{(smtpAccountId || applicationId) && " \u00b7 Custom"}</summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div>
                  <Label>SMTP Account</Label>
                  <Select
                    value={smtpAccountId}
                    onChange={(e) => setSmtpAccountId(e.target.value)}
                    disabled={loading}
                  >
                    <option value="">Automatic SMTP selection</option>
                    {smtpAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.senderEmail}){acc.isDefault ? " \u00b7 Default" : ""}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Application Tag (optional)</Label>
                  <Select
                    value={applicationId}
                    onChange={(e) => setApplicationId(e.target.value)}
                  >
                    <option value="">None</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </details>
          </Card>

          {/* Template / Theme Selector */}
          <Card className="space-y-4 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Template</h2>
              <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSourceTab("theme")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer ${
                    sourceTab === "theme" ? "bg-zinc-100 dark:bg-zinc-800 font-medium" : "text-zinc-500"
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  Themes
                </button>
                <button
                  type="button"
                  onClick={() => setSourceTab("saved")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer ${
                    sourceTab === "saved" ? "bg-zinc-100 dark:bg-zinc-800 font-medium" : "text-zinc-500"
                  }`}
                >
                  <FileCode2 className="w-3 h-3" />
                  Saved ({templates.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab("custom");
                    setSubject("");
                    setHtmlContent("<p>Hi {{name}},</p>\n<p>Write your message here...</p>");
                    setTextContent("Hi {{name}},\n\nWrite your message here...");
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer ${
                    sourceTab === "custom" ? "bg-zinc-100 dark:bg-zinc-800 font-medium" : "text-zinc-500"
                  }`}
                >
                  <PenLine className="w-3 h-3" />
                  Custom
                </button>
              </div>
            </div>

            {sourceTab === "theme" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {EMAIL_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selectedThemeId === preset.id}
                    onClick={() => applyThemePreset(preset.id)}
                    className={`min-h-10 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      selectedThemeId === preset.id
                        ? "border-blue-500 bg-blue-500/5"
                        : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: preset.accent }}
                        />
                        {preset.name}
                      </span>
                      </div>
                  </button>
                ))}
              </div>
            )}

            {sourceTab === "saved" && (
              <div className="space-y-2">
                {templates.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No saved templates yet. Create one in{" "}
                    <Link href="/dashboard/templates" className="text-blue-500 hover:underline">
                      Email Templates
                    </Link>
                    .
                  </p>
                ) : (
                  <div>
                    <Label>Select Saved Template</Label>
                    <Select
                      value={selectedTemplateId}
                      onChange={(e) => applySavedTemplate(e.target.value)}
                    >
                      <option value="">-- Choose a template --</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.category})
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Content Editor */}
          <Card className="space-y-4 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Message</h2>
              <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setEditorTab("html")}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    editorTab === "html" ? "bg-zinc-100 dark:bg-zinc-800 font-medium" : "text-zinc-500"
                  }`}
                >
                  HTML
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab("text")}
                  className={`px-2.5 py-1 rounded cursor-pointer ${
                    editorTab === "text" ? "bg-zinc-100 dark:bg-zinc-800 font-medium" : "text-zinc-500"
                  }`}
                >
                  Plain Text
                </button>
              </div>
            </div>

            <div>
              <Label>Subject</Label>
              <Input
                placeholder="Enter email subject..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            {editorTab === "html" ? (
              <div>
                <Label>HTML Body (supports {"{{variable}}"} placeholders)</Label>
                <Textarea
                  rows={12}
                  value={htmlContent}
                  onChange={(e) => setHtmlContent(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            ) : (
              <div>
                <Label>Plain Text Fallback</Label>
                <Textarea
                  rows={12}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            )}

            {/* Attachments & Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div>
                <Label className="flex items-center gap-1">
                  <CalendarClock className="w-3.5 h-3.5" />
                  Schedule Send (optional)
                </Label>
                <Input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
              </div>
              <div>
                <Label className="flex items-center gap-1">
                  <Paperclip className="w-3.5 h-3.5" />
                  Attachments (max 3.5 MB each)
                </Label>
                <input
                  ref={attachInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleAttachmentUpload}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => attachInputRef.current?.click()}
                  className="w-full justify-center"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  Attach Files ({attachments.length})
                </Button>
              </div>
            </div>

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att, idx) => (
                  <span
                    key={`${att.filename}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 text-xs"
                  >
                    {att.filename}
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${att.filename}`}
                      className="text-zinc-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button type="submit" loading={sending} className="rounded-xl bg-blue-600 px-5 text-white hover:bg-blue-700 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-600">
                <Send className="w-3.5 h-3.5" />
                {mode === "bulk"
                  ? scheduledAt
                    ? `Schedule ${parsedBulk.length} Emails`
                    : `Queue ${parsedBulk.length} Bulk Emails`
                  : scheduledAt
                    ? "Schedule Email"
                    : "Send Email Now"}
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Variables & Live Preview */}
        <div className="min-w-0 space-y-4 xl:sticky xl:top-6">
          <Card className="overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-zinc-500" />
                Live preview
              </span>
              {mode === "bulk" && parsedBulk[0] && (
                <Badge variant="default">Previewing: {parsedBulk[0].to}</Badge>
              )}
            </div>
            <div className="break-words border-b border-zinc-200 px-5 py-3 text-sm dark:border-zinc-800">
              <span className="text-zinc-500">Subject: </span>
              <span className="font-medium">{previewSubject || "(no subject)"}</span>
            </div>
            <div className="bg-zinc-100/70 p-2 sm:p-4 dark:bg-zinc-900">
              <iframe
                title="Email Live Preview"
                sandbox=""
                srcDoc={previewHtml || "<p style='font-family:sans-serif;color:#71717a;padding:16px;'>Empty HTML body</p>"}
                className="block h-[420px] w-full rounded-xl border border-zinc-200 bg-white sm:h-[480px] dark:border-zinc-800"
              />
            </div>
          </Card>
          {detectedVars.length > 0 && (
            <details className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <summary className="cursor-pointer text-sm font-semibold">Personalization ({detectedVars.length})</summary>
              <p className="mb-3 mt-2 text-xs text-zinc-500">
                Set defaults for template fields. Imported recipient values take priority.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {detectedVars.map((key) => (
                  <div key={key}>
                    <Label className="font-mono text-[11px]">{`{{${key}}}`}</Label>
                    <Input
                      value={variables[key] ?? ""}
                      placeholder={key}
                      onChange={(e) =>
                        setVariables((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>
            </details>
          )}

        </div>
      </form>
    </div>
  );
}

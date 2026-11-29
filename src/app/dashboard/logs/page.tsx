"use client";

import React, { useEffect, useState } from "react";
import { ScrollText, Search, RefreshCw, RotateCcw, XCircle, Play, Ban, ShieldOff } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface EmailLogItem {
  id: string;
  fromEmail: string;
  to: string[];
  subject: string;
  status: string;
  smtpAccepted: boolean;
  smtpMessageId: string | null;
  smtpResponse: string | null;
  errorMessage: string | null;
  scheduledAt: string | null;
  sentAt: string | null;
  retryCount: number;
  maxRetries: number;
  durationMs: number | null;
  createdAt: string;
  application: { id: string; name: string } | null;
  smtpAccount: { id: string; name: string; senderEmail: string } | null;
}

interface ActivityLogItem {
  id: string;
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  ipAddress: string | null;
  errorMessage: string | null;
  createdAt: string;
  application: { name: string } | null;
}

interface BlockedItem {
  id: string;
  email: string;
  reason: string | null;
  createdAt: string;
}

export default function LogsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"emails" | "activity" | "blocked">("emails");
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [blockedList, setBlockedList] = useState<BlockedItem[]>([]);
  const [blockEmailInput, setBlockEmailInput] = useState("");
  const [blockReasonInput, setBlockReasonInput] = useState("");
  const [blocking, setBlocking] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [processingQueue, setProcessingQueue] = useState(false);

  const load = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const [res, blockedRes] = await Promise.all([
        fetch(`/api/dashboard/logs?${params.toString()}`),
        fetch("/api/dashboard/blocked"),
      ]);
      if (res.ok) {
        const d = await res.json();
        setLogs(d.logs || []);
        setActivityLogs(d.activityLogs || []);
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
      }
      if (blockedRes.ok) {
        const b = await blockedRes.json();
        setBlockedList(b.blocked || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBlockEmail = async (email: string, reason?: string) => {
    setBlocking(true);
    try {
      const res = await fetch("/api/dashboard/blocked", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, reason }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to block email", description: d.error, variant: "error" });
        return;
      }
      toast({ title: `Blocked ${email}`, variant: "success" });
      setBlockEmailInput("");
      setBlockReasonInput("");
      load(page);
    } finally {
      setBlocking(false);
    }
  };

  const handleUnblockEmail = async (idOrEmail: { id?: string; email?: string }) => {
    const param = idOrEmail.id
      ? `id=${encodeURIComponent(idOrEmail.id)}`
      : `email=${encodeURIComponent(idOrEmail.email || "")}`;
    const res = await fetch(`/api/dashboard/blocked?${param}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Email unblocked", variant: "success" });
      load(page);
    }
  };

  const blockedSet = new Set(blockedList.map((b) => b.email.toLowerCase()));

  useEffect(() => {
    load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    load(1);
  };

  const handleAction = async (action: "retry" | "cancel" | "process_queue", id?: string) => {
    if (action === "process_queue") setProcessingQueue(true);
    try {
      const res = await fetch("/api/dashboard/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id }),
      });
      const d = await res.json();
      if (res.ok) {
        toast({
          title:
            action === "process_queue"
              ? `Queue processed (${d.processed ?? 0} jobs)`
              : action === "retry"
                ? "Retry triggered"
                : "Scheduled email cancelled",
          variant: "success",
        });
        load(page);
      }
    } finally {
      setProcessingQueue(false);
    }
  };

  const renderStatus = (l: EmailLogItem) => {
    if (l.status === "accepted") {
      return <Badge variant="success">SMTP Accepted</Badge>;
    }
    if (l.status === "failed") {
      return <Badge variant="error">Failed</Badge>;
    }
    if (l.status === "queued" || l.status === "retrying") {
      return (
        <Badge variant="warning">
          {l.status} {l.retryCount > 0 ? `(${l.retryCount}/${l.maxRetries})` : ""}
        </Badge>
      );
    }
    return <Badge>{l.status}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Email Logs</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Review sending attempts and SMTP responses. Inbox placement is separate from SMTP acceptance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleAction("process_queue")}
            loading={processingQueue}
          >
            <Play className="w-3.5 h-3.5" />
            Run Queue
          </Button>
          <Button variant="outline" size="sm" onClick={() => load(page)} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--surface-border)] pb-3">
        <div role="group" aria-label="Log views" className="flex flex-wrap items-center gap-1">
          {([
            { id: "emails", label: "Email Logs", count: total },
            { id: "activity", label: "API Requests", count: activityLogs.length },
            { id: "blocked", label: "Blocked Emails", count: blockedList.length },
          ] as const).map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
                tab === id
                  ? "bg-[var(--brand-tint)] text-blue-800 dark:text-blue-200"
                  : "text-zinc-600 hover:bg-[var(--surface)] dark:text-zinc-400"
              }`}
            >
              {label}
              <span className="rounded-full bg-[var(--surface)] px-1.5 text-[11px] tabular-nums">{count}</span>
            </button>
          ))}
        </div>

        {tab === "emails" && (
          <form onSubmit={handleSearchSubmit} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative min-w-36 flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
              <Input
                aria-label="Search recipient or subject"
                placeholder="Search recipient or subject"
                className="w-full pl-8 sm:w-60"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              aria-label="Filter by status"
              className="w-36"
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
            >
              <option value="">All statuses</option>
              <option value="accepted">SMTP Accepted</option>
              <option value="failed">Failed</option>
              <option value="queued">Queued</option>
              <option value="retrying">Retrying</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </form>
        )}
      </div>

      {tab === "emails" ? (
        logs.length === 0 && !loading ? (
          <EmptyState
            icon={ScrollText}
            title="No email logs found"
            description="Emails sent via the REST API or dashboard test tool will appear here."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto" role="region" aria-label="Email log entries" tabIndex={0}>
              <table className="w-full min-w-[39rem] text-left text-sm">
                <thead className="border-b border-[color:var(--surface-border)] bg-zinc-50 text-xs text-zinc-600 dark:bg-zinc-950/50 dark:text-zinc-300">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Message</th>
                    <th scope="col" className="px-4 py-3 font-medium">Routing</th>
                    <th scope="col" className="px-4 py-3 font-medium">Status</th>
                    <th scope="col" className="px-4 py-3 font-medium">Timestamp</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--surface-border)]">
                  {logs.map((l) => (
                    <tr key={l.id} className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                      <td className="max-w-64 px-4 py-3.5">
                        <p className="truncate font-medium" title={l.subject}>{l.subject || "No subject"}</p>
                        <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400" title={l.to.join(", ")}>
                          {l.to.join(", ")}
                        </p>
                        {l.errorMessage && (
                          <p className="mt-1 truncate text-xs text-red-600 dark:text-red-400" title={l.errorMessage}>
                            {l.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="max-w-44 px-4 py-3.5">
                        <p className="truncate text-xs" title={l.application?.name}>{l.application?.name || "Dashboard Test"}</p>
                        <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400" title={l.smtpAccount?.name}>
                          {l.smtpAccount?.name || "—"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">{renderStatus(l)}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums">
                        <time dateTime={l.createdAt}>
                          <span className="block">{new Date(l.createdAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}</span>
                          <span className="mt-0.5 block text-zinc-500 dark:text-zinc-400">{new Date(l.createdAt).toLocaleTimeString()}</span>
                        </time>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {l.status === "failed" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Retry sending"
                              onClick={() => handleAction("retry", l.id)}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          {(l.status === "queued" || l.status === "retrying") && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Cancel scheduled/retrying job"
                              onClick={() => handleAction("cancel", l.id)}
                            >
                              <XCircle className="w-3.5 h-3.5 text-red-500" />
                            </Button>
                          )}
                          {l.to[0] &&
                            (blockedSet.has(l.to[0].toLowerCase()) ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                title={`Unblock ${l.to[0]}`}
                                onClick={() => handleUnblockEmail({ email: l.to[0] })}
                              >
                                <ShieldOff className="w-3.5 h-3.5 text-emerald-500" />
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                title={`Block ${l.to[0]}`}
                                onClick={() => handleBlockEmail(l.to[0], "Blocked from Email Logs")}
                              >
                                <Ban className="w-3.5 h-3.5 text-zinc-400 hover:text-red-500" />
                              </Button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )
      ) : tab === "activity" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Endpoint</th>
                  <th className="px-4 py-3 font-medium">Application</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Duration</th>
                  <th className="px-4 py-3 font-medium">Error</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {activityLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-mono">{a.method}</td>
                    <td className="px-4 py-2.5 font-mono">{a.endpoint}</td>
                    <td className="px-4 py-2.5 text-zinc-500">{a.application?.name || "-"}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={a.statusCode < 400 ? "success" : "error"}>
                        {a.statusCode}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-zinc-500">{a.durationMs}ms</td>
                    <td className="px-4 py-2.5 text-red-500 truncate max-w-[200px]">
                      {a.errorMessage || "-"}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-500 whitespace-nowrap">
                      {new Date(a.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (blockEmailInput.trim()) {
                  handleBlockEmail(blockEmailInput.trim(), blockReasonInput.trim() || undefined);
                }
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <Input
                required
                type="email"
                placeholder="user@example.com"
                value={blockEmailInput}
                onChange={(e) => setBlockEmailInput(e.target.value)}
                className="sm:w-64"
              />
              <Input
                placeholder="Reason (optional, e.g. spam, bounce, unsubscribed)"
                value={blockReasonInput}
                onChange={(e) => setBlockReasonInput(e.target.value)}
                className="flex-1"
              />
              <Button type="submit" variant="danger" loading={blocking}>
                <Ban className="w-3.5 h-3.5" />
                Block Email
              </Button>
            </form>
          </Card>

          {blockedList.length === 0 ? (
            <EmptyState
              icon={Ban}
              title="No blocked emails"
              description="Blocked email addresses will be rejected before reaching SMTP."
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Blocked Email</th>
                      <th className="px-4 py-3 font-medium">Reason</th>
                      <th className="px-4 py-3 font-medium">Blocked At</th>
                      <th className="px-4 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {blockedList.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                          {b.email}
                        </td>
                        <td className="px-4 py-3 text-zinc-500">{b.reason || "—"}</td>
                        <td className="px-4 py-3 text-zinc-500 whitespace-nowrap">
                          {new Date(b.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleUnblockEmail({ id: b.id })}
                          >
                            <ShieldOff className="w-3.5 h-3.5 text-emerald-500" />
                            Unblock
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

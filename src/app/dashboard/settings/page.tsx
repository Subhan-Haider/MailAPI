"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Play, User } from "lucide-react";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/providers";

interface Profile {
  uid: string;
  email: string;
  name: string;
  avatar?: string | null;
  role?: string;
  createdAt?: string;
  lastLogin?: string;
  metadata?: Record<string, unknown>;
}

interface SettingsData {
  user: Profile;
  security: {
    authorizedEmails: string[];
    requireHttps: boolean;
    corsEnabled: boolean;
    nodeEnv: string;
    smtpEnvEnabled: boolean;
    smtpEnvHost: string;
    smtpEnvFrom: string;
  };
  queue: {
    pendingJobs: number;
    failedJobs: number;
  };
}

export default function SettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<SettingsData | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("");
  const [prefTheme, setPrefTheme] = useState("dark");
  const [savingProfile, setSavingProfile] = useState(false);
  const [runningQueue, setRunningQueue] = useState(false);
  const [togglingCors, setTogglingCors] = useState(false);

  const load = async () => {
    const [settingsRes, profileRes] = await Promise.all([
      fetch("/api/dashboard/settings"),
      fetch("/api/auth/profile"),
    ]);

    if (settingsRes.status === 401 || profileRes.status === 401) {
      router.replace("/login");
      return;
    }

    if (settingsRes.ok) {
      setData(await settingsRes.json());
    }
    if (profileRes.ok) {
      const pData = await profileRes.json();
      const p = pData.profile as Profile;
      setProfile(p);
      setName(p.name || "");
      setAvatar(p.avatar || "");
      setPrefTheme(String(p.metadata?.theme || "dark"));
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          avatar: avatar.trim() || null,
          metadata: {
            ...(profile?.metadata || {}),
            theme: prefTheme,
          },
        }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Profile update failed", description: json.error, variant: "error" });
        return;
      }
      toast({ title: "Profile updated", variant: "success" });
      load();
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleCors = async () => {
    if (!data) return;
    const next = !data.security.corsEnabled;
    setTogglingCors(true);
    try {
      const res = await fetch("/api/dashboard/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_cors", enabled: next }),
      });
      if (res.ok) {
        toast({
          title: next ? "API CORS enabled" : "API CORS disabled",
          description: next
            ? "Browsers can call /api/v1/* from external origins."
            : "Cross-origin browser requests to /api/v1/* are now blocked.",
          variant: "success",
        });
        load();
      }
    } finally {
      setTogglingCors(false);
    }
  };

  const handleProcessQueue = async () => {
    setRunningQueue(true);
    try {
      const res = await fetch("/api/dashboard/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "process_queue" }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const json = await res.json();
      if (res.ok) {
        toast({
          title: "Queue processed",
          description: `Processed ${json.processed} jobs (${json.accepted} accepted)`,
          variant: "success",
        });
        load();
      }
    } finally {
      setRunningQueue(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Settings & Profile</h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
          Manage your profile via storage.subhanh.com, review security posture, and run queue jobs.
        </p>
      </div>

      {/* Profile Settings */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatar}
                alt={name || "Avatar"}
                className="w-11 h-11 rounded-full object-cover border border-zinc-200 dark:border-zinc-800"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                <User className="w-5 h-5 text-zinc-500" />
              </div>
            )}
            <div>
              <h2 className="text-sm font-semibold">Profile Settings</h2>
              <p className="text-xs text-zinc-500">{profile?.email || "—"}</p>
            </div>
          </div>
          {profile?.role && <Badge variant="info">Role: {profile.role}</Badge>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 p-3">
          <div>
            <span className="text-zinc-500">UID:</span>{" "}
            <code className="text-zinc-800 dark:text-zinc-200">{profile?.uid || "-"}</code>
          </div>
          <div>
            <span className="text-zinc-500">Email:</span>{" "}
            <span className="font-medium">{profile?.email || "-"}</span>
          </div>
          <div>
            <span className="text-zinc-500">Created:</span>{" "}
            <span>{profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : "-"}</span>
          </div>
          <div>
            <span className="text-zinc-500">Last Login:</span>{" "}
            <span>{profile?.lastLogin ? new Date(profile.lastLogin).toLocaleString() : "-"}</span>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3 max-w-md">
          <div>
            <Label>Display Name</Label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Doe"
            />
          </div>
          <div>
            <Label>Avatar URL</Label>
            <Input
              type="url"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
            />
          </div>
          <div>
            <Label>Preferred Theme (Metadata Preference)</Label>
            <Select value={prefTheme} onChange={(e) => setPrefTheme(e.target.value)}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </Select>
          </div>
          <Button type="submit" loading={savingProfile}>
            Save Profile
          </Button>
        </form>
      </Card>

      {/* Security Configuration */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <h2 className="text-sm font-semibold">Access & Security Configuration</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-zinc-500">Authentication Provider</p>
            <p className="font-medium mt-0.5">https://storage.subhanh.com</p>
          </div>
          <div>
            <p className="text-zinc-500">HTTPS Enforcement (Production)</p>
            <div className="mt-0.5">
              {data?.security.requireHttps ? (
                <Badge variant="success">Enforced (REQUIRE_HTTPS=true)</Badge>
              ) : (
                <Badge variant="warning">Disabled (REQUIRE_HTTPS=false)</Badge>
              )}
            </div>
          </div>
          <div className="sm:col-span-2">
            <p className="text-zinc-500">Authorized Emails (AUTHORIZED_EMAILS)</p>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {data?.security.authorizedEmails.map((em) => (
                <Badge key={em} variant="info">
                  {em}
                </Badge>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <p className="text-zinc-500">Environment SMTP Sync</p>
            <p className="font-medium mt-0.5">
              {data?.security.smtpEnvEnabled
                ? `Enabled (${data.security.smtpEnvHost} · From: ${data.security.smtpEnvFrom})`
                : "Disabled"}
            </p>
          </div>
        </div>
      </Card>

      {/* API CORS Toggle */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">API CORS (Browser Requests)</h2>
            {data?.security.corsEnabled ? (
              <Badge variant="success">Enabled</Badge>
            ) : (
              <Badge variant="error">Disabled</Badge>
            )}
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            Allow external browser pages (like API testers) to call <code>/api/v1/*</code>. Turn off in production if only backend servers call your API.
          </p>
        </div>
        <Button
          variant={data?.security.corsEnabled ? "outline" : "primary"}
          size="sm"
          onClick={handleToggleCors}
          loading={togglingCors}
        >
          {data?.security.corsEnabled ? "Turn Off CORS" : "Turn On CORS"}
        </Button>
      </Card>

      {/* Queue Controls */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold">Persistent Job Queue</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {data?.queue.pendingJobs ?? 0} pending / retrying jobs · {data?.queue.failedJobs ?? 0} failed jobs
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleProcessQueue} loading={runningQueue}>
          <Play className="w-3.5 h-3.5" />
          Process Queue Now
        </Button>
      </Card>
    </div>
  );
}

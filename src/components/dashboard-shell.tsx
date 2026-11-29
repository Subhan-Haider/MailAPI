"use client";

import React, { useState } from "react";
import Image from "next/image";
import logo from "@/app/icon.png";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Server,
  AppWindow,
  KeyRound,
  FileCode2,
  ScrollText,
  BookOpen,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Webhook,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/providers";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/smtp", label: "SMTP Accounts", icon: Server },
      { href: "/dashboard/discord", label: "Discord Webhooks", icon: Webhook },
      { href: "/dashboard/applications", label: "Applications", icon: AppWindow },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
  {
    label: "Email operations",
    items: [
      { href: "/dashboard/templates", label: "Email Templates", icon: FileCode2 },
      { href: "/dashboard/logs", label: "Email Logs", icon: ScrollText },
    ],
  },
  {
    label: "Developer",
    items: [
      { href: "/dashboard/keys", label: "API Keys", icon: KeyRound },
      { href: "/dashboard/docs", label: "API Documentation", icon: BookOpen },
    ],
  },
];

const iconButtonClass =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-[var(--brand-tint)] hover:text-blue-800 dark:text-zinc-400 dark:hover:text-blue-200";

export function DashboardShell({
  user,
  children,
}: {
  user: { name: string; email: string; avatar?: string | null };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const initials = (user.name || user.email || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const renderAvatar = (sizeClass = "w-8 h-8 text-xs") =>
    user.avatar && !avatarError ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatar}
        alt={user.name}
        onError={() => setAvatarError(true)}
        className={`${sizeClass} rounded-full object-cover border border-[color:var(--surface-border)] shrink-0`}
      />
    ) : (
      <div
        className={`${sizeClass} rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center font-semibold shrink-0`}
      >
        {initials}
      </div>
    );

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const renderNav = (compact: boolean, closeOnNavigate = false) => (
    <nav aria-label="Dashboard" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
      {NAV_GROUPS.map((group, index) => (
        <div key={group.label} className={cn(index > 0 && "mt-4 border-t border-[color:var(--surface-border)] pt-3")}>
          {!compact && <p className="mb-1.5 px-3 text-xs font-medium text-zinc-500 dark:text-zinc-400">{group.label}</p>}
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
              return (
                <li key={href}>
                  <Link
                    aria-current={active ? "page" : undefined}
                    aria-label={compact ? label : undefined}
                    href={href}
                    onClick={closeOnNavigate ? () => setMobileOpen(false) : undefined}
                    title={compact ? label : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-lg text-sm font-medium transition-colors",
                      compact ? "justify-center" : "px-3",
                      active
                        ? "bg-[var(--brand-tint)] text-blue-800 dark:text-blue-200"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {!compact && <span className="truncate">{label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const renderAccount = (compact: boolean) => (
    <div className="shrink-0 border-t border-[color:var(--surface-border)] p-2.5">
      <div className={cn("flex gap-2 rounded-xl bg-zinc-50 p-2 dark:bg-zinc-950/40", compact ? "flex-col items-center" : "items-center")}>
        <div title={`${user.name} (${user.email})`}>{renderAvatar()}</div>
        {!compact && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">{user.name}</p>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{user.email}</p>
          </div>
        )}
        <div className={cn("flex items-center", compact && "flex-col")}>
          <button type="button" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle theme" className={iconButtonClass}>
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button type="button" onClick={handleLogout} aria-label="Sign out" title="Sign out" className={cn(iconButtonClass, "hover:text-red-600 dark:hover:text-red-400")}>
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--background)]">
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col self-start border-r border-[color:var(--surface-border)] bg-[var(--surface)] transition-[width] duration-200 motion-reduce:transition-none md:flex",
          collapsed ? "w-[4.25rem]" : "w-64"
        )}
      >
        <div className={cn(
          "flex shrink-0 items-center border-b border-[color:var(--surface-border)]",
          collapsed ? "flex-col gap-2 py-3" : "h-16 justify-between gap-2 px-4"
        )}>
          <Link href="/dashboard" aria-label="MailAPI overview" className="flex min-w-0 items-center gap-2.5 rounded-md">
            <Image src={logo} alt="" width={32} height={32} unoptimized className="shrink-0" />
            {!collapsed && <span className="truncate text-base font-semibold tracking-tight">MailAPI</span>}
          </Link>
          <button type="button" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"} className={iconButtonClass}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>

        {renderNav(collapsed)}
        {renderAccount(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" onKeyDown={(event) => {
          if (event.key === "Escape") setMobileOpen(false);
        }}>
          <div aria-hidden="true" className="absolute inset-0 bg-slate-950/45" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-dvh w-72 max-w-[88vw] flex-col border-r border-[color:var(--surface-border)] bg-[var(--surface)] shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-[color:var(--surface-border)] px-4">
              <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 font-semibold tracking-tight">
                <Image src={logo} alt="" width={32} height={32} unoptimized />
                MailAPI
              </Link>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close sidebar" className={iconButtonClass}>
                <X className="size-5" />
              </button>
            </div>
            {renderNav(false, true)}
            {renderAccount(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden h-16 flex items-center justify-between px-4 border-b border-[color:var(--surface-border)] bg-[var(--surface)]">
          <div className="flex items-center gap-2.5">
            <button type="button" aria-label="Open sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="p-1.5 -ml-1.5 text-zinc-600 dark:text-zinc-400">
              <Menu className="w-5 h-5" />
            </button>
            <Image src={logo} alt="" width={24} height={24} unoptimized className="shrink-0" />
            <span className="font-semibold text-sm">MailAPI</span>
          </div>
          <button type="button" aria-label="Toggle theme" onClick={toggleTheme} className="p-1.5 text-zinc-600 dark:text-zinc-400">
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:px-10 lg:py-9 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

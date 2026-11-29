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

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/smtp", label: "SMTP Accounts", icon: Server },
  { href: "/dashboard/discord", label: "Discord Webhooks", icon: Webhook },
  { href: "/dashboard/applications", label: "Applications", icon: AppWindow },
  { href: "/dashboard/keys", label: "API Keys", icon: KeyRound },
  { href: "/dashboard/templates", label: "Email Templates", icon: FileCode2 },
  { href: "/dashboard/logs", label: "Email Logs", icon: ScrollText },
  { href: "/dashboard/docs", label: "API Documentation", icon: BookOpen },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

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

  const renderNav = (isMobile = false) => (
    <nav className="flex-1 space-y-1 px-2.5 py-3">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            aria-current={active ? "page" : undefined}
            href={item.href}
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-[var(--brand-tint)] text-blue-800 dark:text-blue-200"
                : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            )}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[var(--background)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-[color:var(--surface-border)] bg-[var(--surface)] transition-all duration-200 shrink-0",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className="h-16 flex items-center justify-between px-3.5 border-b border-[color:var(--surface-border)]">
          <Link href="/dashboard" aria-label={collapsed ? "MailAPI" : undefined} className="flex items-center gap-2.5 overflow-hidden">
            <Image src={logo} alt="" width={28} height={28} unoptimized className="shrink-0" />
            {!collapsed && (
              <span className="font-semibold tracking-tight text-sm text-zinc-950 dark:text-zinc-50">
                MailAPI
              </span>
            )}
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderNav(false)}

        <div className="border-t border-[color:var(--surface-border)] p-3 space-y-2">
          {!collapsed ? (
            <div className="flex items-center gap-2.5 px-1.5 py-1">
              {renderAvatar("w-8 h-8 text-xs")}
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-zinc-500 truncate">{user.email}</p>
              </div>
            </div>
          ) : (
            <div className="flex justify-center py-1" title={`${user.name} (${user.email})`}>
              {renderAvatar("w-8 h-8 text-xs")}
            </div>
          )}
          <div className={cn("flex items-center gap-1", collapsed ? "flex-col" : "justify-between")}>
            <button
              onClick={toggleTheme}
              className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
              title="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {!collapsed && <span>{theme === "dark" ? "Light" : "Dark"}</span>}
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
              {!collapsed && <span>Sign out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[var(--surface)] border-r border-[color:var(--surface-border)] flex flex-col z-10">
            <div className="h-16 flex items-center justify-between px-4 border-b border-[color:var(--surface-border)]">
              <div className="flex items-center gap-2">
                <Image src={logo} alt="" width={28} height={28} unoptimized className="shrink-0" />
                <span className="font-semibold text-sm">MailAPI</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-1 text-zinc-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav(true)}
            <div className="border-t border-[color:var(--surface-border)] p-3 flex items-center justify-between">
              <button
                onClick={toggleTheme}
                className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 px-2 py-1.5"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-xs text-red-600 px-2 py-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden h-16 flex items-center justify-between px-4 border-b border-[color:var(--surface-border)] bg-[var(--surface)]">
          <div className="flex items-center gap-2.5">
            <button onClick={() => setMobileOpen(true)} className="p-1.5 -ml-1.5 text-zinc-600 dark:text-zinc-400">
              <Menu className="w-5 h-5" />
            </button>
            <Image src={logo} alt="" width={24} height={24} unoptimized className="shrink-0" />
            <span className="font-semibold text-sm">MailAPI</span>
          </div>
          <button onClick={toggleTheme} className="p-1.5 text-zinc-600 dark:text-zinc-400">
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

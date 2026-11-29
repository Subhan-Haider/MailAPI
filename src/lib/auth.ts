import { cookies } from "next/headers";
import { isEmailAuthorized, getAuthorizedEmails } from "@/lib/env";

const COOKIE_NAME = "mailapi_token";
export const AUTH_API_BASE = (process.env.AUTH_API_URL || "https://storage.subhanh.com").replace(/\/+$/, "");

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  avatar?: string | null;
  role?: string;
  createdAt?: string;
  lastLogin?: string;
  metadata?: Record<string, unknown>;
}

export async function setSessionTokenCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.REQUIRE_HTTPS === "true",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value || null;
}

/**
 * Validates the JWT against https://storage.subhanh.com/auth/me before granting access.
 * Returns null if missing, expired, invalid, or not in AUTHORIZED_EMAILS (when configured).
 */
export async function getSessionUser(): Promise<UserProfile | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    const res = await fetch(`${AUTH_API_BASE}/auth/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as {
      uid?: string;
      profile?: Partial<UserProfile>;
    };

    const profile = data.profile;
    if (!profile || !profile.email) {
      return null;
    }

    // If AUTHORIZED_EMAILS is configured, enforce dashboard allowlist
    if (getAuthorizedEmails().length > 0 && !isEmailAuthorized(profile.email)) {
      return null;
    }

    return {
      uid: profile.uid || data.uid || "",
      email: profile.email,
      name: profile.name || profile.email,
      avatar: profile.avatar ?? null,
      role: profile.role || "user",
      createdAt: profile.createdAt,
      lastLogin: profile.lastLogin,
      metadata: profile.metadata || {},
    };
  } catch {
    return null;
  }
}

/**
 * CSRF origin check for mutating dashboard API requests.
 */
export function verifyCsrfOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

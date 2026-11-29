export function getAuthorizedEmails(): string[] {
  const raw = (process.env.AUTHORIZED_EMAILS || "").replace(/^["']|["']$/g, "");
  return raw
    .split(",")
    .map((e) => e.trim().replace(/^["']|["']$/g, "").toLowerCase())
    .filter(Boolean);
}

export function isEmailAuthorized(email: string): boolean {
  const authorized = getAuthorizedEmails();
  if (authorized.length === 0) return false;
  return authorized.includes(email.trim().toLowerCase());
}

export function isHttpsRequired(): boolean {
  return process.env.REQUIRE_HTTPS === "true";
}

export function checkHttpsRequest(req: Request): boolean {
  if (!isHttpsRequired() || process.env.NODE_ENV !== "production") {
    return true;
  }
  const proto = req.headers.get("x-forwarded-proto") || "";
  if (proto.toLowerCase() === "https") return true;
  try {
    const url = new URL(req.url);
    return url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

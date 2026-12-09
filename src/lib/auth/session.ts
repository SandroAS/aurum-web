import type { Role, User } from "@/lib/api/types";

export interface SessionHint {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatar_url: string | null;
  org: string | null;
}

// Edge-safe base64url helpers (middleware runs on the edge runtime).
const toB64Url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64Url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

export function encodeSession(user: User): string {
  const hint: SessionHint = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar_url: user.avatar_url,
    org: user.organization?.name ?? null,
  };
  return toB64Url(JSON.stringify(hint));
}

export function decodeSession(value: string | undefined | null): SessionHint | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(fromB64Url(value)) as SessionHint;
    return parsed?.id && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

/** Reads `exp` from a JWT without verifying it (the API verifies). */
export function tokenExpiresAt(token: string | undefined | null): number | null {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const payload = JSON.parse(fromB64Url(part)) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isExpiringSoon(token: string | undefined | null, skewMs = 30_000) {
  const exp = tokenExpiresAt(token);
  return exp === null ? !token : exp - skewMs < Date.now();
}

/**
 * Returns `next` only if it is a same-origin path (for post-login redirects).
 * `startsWith("/")` alone is not enough: `//evil.test` and `/\evil.test` are off-site.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next?.startsWith("/")) return null;
  const base = "http://same-origin.invalid";
  try {
    const url = new URL(next, base);
    return url.origin === base ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

/**
 * Helpers for testing the BFF (route handlers, middleware, server-side lib).
 * Tests that import server modules must mock
 * `server-only` (`vi.mock("server-only", () => ({}))`).
 */
import type { NextResponse } from "next/server";
import { mockToken } from "@/mocks/handlers";
import { db } from "@/mocks/db";
import type { AuthResponse, Role } from "@/lib/api/types";
import { encodeSession } from "@/lib/auth/session";

export const API = "http://api.test/api/v1";
export const APP = "http://localhost:3000";

/** Unsigned JWT-shaped token with a given lifetime (negative = already expired). */
export function jwt(ttlSec: number, role: Role = "CLIENT", sub = "u_test") {
  return mockToken({ id: sub, role }, "access", ttlSec);
}

/** Real token pair + user from the contract mock API (also registers the refresh token). */
export async function loginAs(email: string): Promise<AuthResponse> {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "Aurum!2026" }),
  });
  if (!res.ok) throw new Error(`login failed for ${email}: ${res.status}`);
  return (await res.json()) as AuthResponse;
}

export function sessionCookieFor(email: string) {
  const user = db().users.find((u) => u.email === email);
  if (!user) throw new Error(`unknown user ${email}`);
  return encodeSession(user);
}

/** Minimal stand-in for the `cookies()` store from `next/headers`. */
export function cookieJar(values: Record<string, string | undefined>) {
  return {
    get: (name: string) => (values[name] === undefined ? undefined : { name, value: values[name] }),
  };
}

export const cookieHeader = (values: Record<string, string>) =>
  Object.entries(values)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");

/** Parsed `Set-Cookie` headers of a response, keyed by cookie name. */
export function setCookies(res: Response | NextResponse) {
  const out: Record<string, { value: string; attrs: string }> = {};
  for (const raw of res.headers.getSetCookie()) {
    const [pair = "", ...rest] = raw.split(";");
    const idx = pair.indexOf("=");
    out[pair.slice(0, idx).trim()] = { value: decodeURIComponent(pair.slice(idx + 1)), attrs: rest.join(";").toLowerCase() };
  }
  return out;
}

/**
 * `@/lib/api/browser` builds its client at import time, and openapi-fetch
 * captures `globalThis.fetch` then — before MSW patches it in `beforeAll`.
 * Use as `vi.mock("@/lib/api/browser", () => import("@/test/bff").then((m) => m.browserApiModule()))`
 * to get the same client bound to the fetch in effect at call time.
 */
export async function browserApiModule() {
  const { createAurumClient } = await import("@/lib/api/client");
  return { api: createAurumClient({ baseUrl: `${window.location.origin}/api/proxy`, fetch: (req) => globalThis.fetch(req) }) };
}

/** next-themes and Sonner need `matchMedia`, which jsdom lacks. */
export function stubMatchMedia() {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

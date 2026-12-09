import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { decodeSession } from "@/lib/auth/session";
import { API_URL } from "@/lib/env";
import { createAurumClient } from "./client";
import { isApiError } from "./errors";
import { upstreamFetch } from "./upstream";

/**
 * Anonymous, cacheable client for public pages (SEO-critical, identical for
 * every visitor). Responses are cached in the Next data cache and revalidated
 * every `revalidate` seconds (ISR-style). Per-user bits such as `is_favorite`
 * are layered on in the browser with TanStack Query.
 */
export function publicApi(revalidate = 60) {
  return createAurumClient({
    baseUrl: API_URL,
    fetch: (req) => upstreamFetch(req, { next: { revalidate, tags: ["catalog"] } } as RequestInit),
  });
}

/**
 * Authenticated client for server components in the portals. Reads the
 * httpOnly access-token cookie; middleware has already refreshed it if it
 * was about to expire. Never cached.
 */
export const serverApi = cache(async () => {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  return createAurumClient({
    baseUrl: API_URL,
    fetch: (req) => {
      if (token) req.headers.set("authorization", `Bearer ${token}`);
      return upstreamFetch(req, { cache: "no-store" });
    },
  });
});

/** Lightweight session hint from the cookie (no network). */
export const getSessionHint = cache(async () => {
  const jar = await cookies();
  return decodeSession(jar.get(SESSION_COOKIE)?.value);
});

/** Swallows 404s into null so pages can call notFound(). */
export async function orNull<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (isApiError(e) && (e.status === 404 || e.status === 403)) return null;
    throw e;
  }
}

import "server-only";
import type { AuthTokens } from "@/lib/api/types";
import { apiUrl, upstreamFetch } from "@/lib/api/upstream";

/** Exchanges a refresh token for a new (rotated) token pair. Returns null when the session is gone. */
export async function refreshTokens(refreshToken: string): Promise<AuthTokens | null> {
  const res = await upstreamFetch(
    new Request(apiUrl("/auth/refresh"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    }),
  );
  if (!res.ok) return null;
  return (await res.json()) as AuthTokens;
}

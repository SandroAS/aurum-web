import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clearAuthCookies, setAuthCookies } from "@/lib/auth/cookies";
import { REFRESH_COOKIE } from "@/lib/auth/constants";
import { refreshTokens } from "@/lib/auth/refresh";

/** Rotates the token pair. Called by middleware (proactively) and by the client on demand. */
export async function POST() {
  const jar = await cookies();
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  const tokens = refresh ? await refreshTokens(refresh) : null;
  if (!tokens) {
    const res = NextResponse.json({ error: { code: "unauthorized", message: "Session expired" } }, { status: 401 });
    clearAuthCookies(res);
    return res;
  }
  const res = NextResponse.json({ ok: true });
  setAuthCookies(res, tokens);
  return res;
}

import "server-only";
import type { NextResponse } from "next/server";
import type { AuthTokens, User } from "@/lib/api/types";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "./constants";
import { encodeSession, tokenExpiresAt } from "./session";

const secure = process.env.NODE_ENV === "production" && !process.env.PLAYWRIGHT_INSECURE_COOKIES;
const base = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
const WEEK = 7 * 24 * 3600;

export function setAuthCookies(res: NextResponse, tokens: AuthTokens, user?: User) {
  const accessExp = tokenExpiresAt(tokens.access_token);
  res.cookies.set(ACCESS_COOKIE, tokens.access_token, {
    ...base,
    maxAge: accessExp ? Math.max(60, Math.floor((accessExp - Date.now()) / 1000)) : 15 * 60,
  });
  res.cookies.set(REFRESH_COOKIE, tokens.refresh_token, { ...base, maxAge: WEEK });
  if (user) res.cookies.set(SESSION_COOKIE, encodeSession(user), { ...base, maxAge: WEEK });
}

export function clearAuthCookies(res: NextResponse) {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE]) res.cookies.set(name, "", { ...base, maxAge: 0 });
}

import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, AREA_ROLES, REFRESH_COOKIE, ROLE_HOME, SESSION_COOKIE } from "@/lib/auth/constants";
import { decodeSession, isExpiringSoon, safeNextPath } from "@/lib/auth/session";

/**
 * Route protection + proactive token refresh.
 * - Unauthenticated users hitting a portal are sent to /login?next=…
 * - Users in the wrong area are sent to their own home.
 * - If the access token is expired/expiring, we refresh through our own BFF
 *   route before rendering, so server components always have a valid bearer.
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const area = AREA_ROLES.find((a) => pathname === a.prefix || pathname.startsWith(`${a.prefix}/`));
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;

  if (pathname === "/login" && session && refresh) {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(next ?? ROLE_HOME[session.role], request.url));
  }
  if (!area) return NextResponse.next();

  if (!session || !refresh) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (!area.roles.includes(session.role)) {
    return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
  }

  if (isExpiringSoon(request.cookies.get(ACCESS_COOKIE)?.value)) {
    const r = await fetch(new URL("/api/auth/refresh", request.url), {
      method: "POST",
      headers: { cookie: request.headers.get("cookie") ?? "" },
    }).catch(() => null);
    if (!r?.ok) {
      const url = new URL("/login", request.url);
      url.searchParams.set("next", pathname + search);
      url.searchParams.set("expired", "1");
      return NextResponse.redirect(url);
    }
    // Forward the rotated cookies to this render *and* to the browser.
    const setCookies = r.headers.getSetCookie();
    const fresh = new Map<string, string>();
    for (const c of setCookies) {
      const [pair] = c.split(";");
      const idx = pair?.indexOf("=") ?? -1;
      if (pair && idx > 0) fresh.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
    for (const [k, v] of fresh) request.cookies.set(k, v);
    const res = NextResponse.next({ request: { headers: request.headers } });
    for (const c of setCookies) res.headers.append("set-cookie", c);
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/agent/:path*", "/broker/:path*", "/manage/:path*", "/login"],
};

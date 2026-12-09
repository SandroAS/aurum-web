import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/auth/constants";
import { clearAuthCookies, setAuthCookies } from "@/lib/auth/cookies";
import { refreshTokens } from "@/lib/auth/refresh";
import { apiUrl, upstreamFetch } from "@/lib/api/upstream";

export const dynamic = "force-dynamic";

/** Request headers worth forwarding to the API. Everything else (cookies!) stays here. */
const FORWARD = ["content-type", "accept", "idempotency-key", "if-none-match"];
/** Paths the browser may never reach through the proxy — auth goes through /api/auth/*. */
const BLOCKED = /^\/?auth\//;

async function handle(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const joined = path.map(encodeURIComponent).join("/");
  // Dot segments would be normalised by the URL parser (`../v1/auth/login`), sidestepping BLOCKED.
  if (path.some((s) => s === "." || s === "..") || BLOCKED.test(joined)) return NextResponse.json({ error: { code: "forbidden", message: "Use /api/auth" } }, { status: 403 });

  const target = `${apiUrl(joined)}${request.nextUrl.search}`;
  const headers = new Headers();
  for (const h of FORWARD) {
    const v = request.headers.get(h);
    if (v) headers.set(h, v);
  }
  const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer();

  const send = (token?: string) => {
    const h = new Headers(headers);
    if (token) h.set("authorization", `Bearer ${token}`);
    return upstreamFetch(new Request(target, { method: request.method, headers: h, body, cache: "no-store" }));
  };

  let access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  let refreshed: Awaited<ReturnType<typeof refreshTokens>> = null;

  // No access cookie but a refresh token (cookie expired): refresh first.
  if (!access && refresh) {
    refreshed = await refreshTokens(refresh);
    access = refreshed?.access_token;
  }
  let upstream = await send(access);

  // Transparent refresh-and-retry once on 401.
  if (upstream.status === 401 && refresh && !refreshed) {
    refreshed = await refreshTokens(refresh);
    if (refreshed) upstream = await send(refreshed.access_token);
  }

  const resHeaders = new Headers();
  for (const h of ["content-type", "etag", "idempotent-replayed", "retry-after"]) {
    const v = upstream.headers.get(h);
    if (v) resHeaders.set(h, v);
  }
  resHeaders.set("cache-control", "no-store");
  const res = new NextResponse(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers: resHeaders });
  if (refreshed) setAuthCookies(res, refreshed);
  else if (upstream.status === 401 && refresh) clearAuthCookies(res);
  return res;
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };

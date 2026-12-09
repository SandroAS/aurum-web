import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { freshDb } from "@/test/utils";
import { API, APP, cookieHeader, jwt, loginAs, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { DELETE, GET, POST } from "./route";

vi.mock("server-only", () => ({}));

function call(
  handler: typeof GET,
  path: string,
  { cookies = {}, headers = {}, method = "GET", body }: { cookies?: Record<string, string>; headers?: Record<string, string>; method?: string; body?: string } = {},
) {
  const url = new URL(`/api/proxy/${path}`, APP);
  const segments = url.pathname.replace(/^\/api\/proxy\//, "").split("/").map(decodeURIComponent);
  const h = new Headers(headers);
  if (Object.keys(cookies).length) h.set("cookie", cookieHeader(cookies));
  const req = new NextRequest(url, { method, headers: h, body });
  return handler(req, { params: Promise.resolve({ path: segments }) });
}

/** Captures every request that reaches the upstream API for one path. */
function spyUpstream(method: "get" | "post" | "delete", path: string, respond: (req: Request, n: number) => Response) {
  const seen: Request[] = [];
  server.use(
    http[method](`${API}${path}`, ({ request }) => {
      seen.push(request.clone());
      return respond(request, seen.length);
    }),
  );
  return seen;
}

beforeEach(() => freshDb());

describe("BFF proxy /api/proxy/*", () => {
  it("attaches the bearer from the httpOnly cookie and returns the upstream payload", async () => {
    const { access_token, refresh_token } = await loginAs("client@aurum.dev");
    const res = await call(GET, "me", { cookies: { [ACCESS_COOKIE]: access_token, [REFRESH_COOKIE]: refresh_token } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ email: "client@aurum.dev", role: "CLIENT" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.getSetCookie()).toEqual([]); // nothing rotated
  });

  it("refuses to proxy auth endpoints so tokens can only move through /api/auth", async () => {
    const seen = spyUpstream("post", "/auth/refresh", () => HttpResponse.json({}));
    const res = await call(POST, "auth/refresh", { method: "POST", body: "{}" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: "forbidden", message: "Use /api/auth" } });
    expect(seen).toHaveLength(0);
  });

  it.each([
    ["dot segments", ["..", "v1", "auth", "login"]],
    ["a leading dot segment", [".", "auth", "login"]],
  ])("cannot be steered into the auth endpoints with %s", async (_label, segments) => {
    const seen = spyUpstream("post", "/auth/login", () => HttpResponse.json({ access_token: "leaked" }));
    const req = new NextRequest(new URL("/api/proxy/x", APP), { method: "POST", body: "{}" });
    const res = await POST(req, { params: Promise.resolve({ path: segments }) });
    expect(res.status).toBe(403);
    expect(seen).toHaveLength(0);
  });

  it("forwards the query string and only allow-listed request headers", async () => {
    const seen = spyUpstream("get", "/listings", () => HttpResponse.json({ data: [] }));
    await call(GET, "listings?city=Malibu&beds=3&beds=4", {
      cookies: { [ACCESS_COOKIE]: "at-123", other: "x" },
      headers: { accept: "application/json", "if-none-match": 'W/"1"', "x-forwarded-for": "1.2.3.4", authorization: "Bearer spoofed", origin: "https://evil.test" },
    });
    expect(seen).toHaveLength(1);
    const up = seen[0]!;
    expect(new URL(up.url).search).toBe("?city=Malibu&beds=3&beds=4");
    expect(up.headers.get("authorization")).toBe("Bearer at-123"); // from the cookie, never from the browser
    expect(up.headers.get("accept")).toBe("application/json");
    expect(up.headers.get("if-none-match")).toBe('W/"1"');
    expect(up.headers.get("cookie")).toBeNull();
    expect(up.headers.get("x-forwarded-for")).toBeNull();
    expect(up.headers.get("origin")).toBeNull();
  });

  it("forwards method, body and idempotency key, and exposes only allow-listed response headers", async () => {
    const seen = spyUpstream("post", "/rent-invoices/inv_1/pay", () =>
      HttpResponse.json(
        { ok: true },
        { status: 201, headers: { etag: '"v2"', "idempotent-replayed": "true", "retry-after": "5", "x-internal-trace": "secret", "set-cookie": "upstream=1" } },
      ),
    );
    const res = await call(POST, "rent-invoices/inv_1/pay", {
      method: "POST",
      cookies: { [ACCESS_COOKIE]: "at" },
      headers: { "content-type": "application/json", "idempotency-key": "key-1" },
      body: JSON.stringify({ amount: 1 }),
    });
    expect(await seen[0]!.json()).toEqual({ amount: 1 });
    expect(seen[0]!.headers.get("idempotency-key")).toBe("key-1");
    expect(seen[0]!.headers.get("content-type")).toBe("application/json");
    expect(res.status).toBe(201);
    expect(res.headers.get("etag")).toBe('"v2"');
    expect(res.headers.get("idempotent-replayed")).toBe("true");
    expect(res.headers.get("retry-after")).toBe("5");
    expect(res.headers.get("x-internal-trace")).toBeNull();
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("re-encodes path segments so they cannot escape the API base", async () => {
    const seen = spyUpstream("get", "/listings/:slug", () => HttpResponse.json({}));
    await call(GET, "listings/a%2F..%2Fadmin");
    expect(new URL(seen[0]!.url).pathname).toBe("/api/v1/listings/a%2F..%2Fadmin");
  });

  it("passes 204 through with an empty body", async () => {
    spyUpstream("delete", "/me/favorites/:id", () => new HttpResponse(null, { status: 204 }));
    const res = await call(DELETE, "me/favorites/l_1", { method: "DELETE", cookies: { [ACCESS_COOKIE]: "at" } });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });

  it("passes upstream error envelopes through unchanged", async () => {
    spyUpstream("get", "/deals/:id", () => HttpResponse.json({ error: { code: "not_found", message: "Deal not found" } }, { status: 404 }));
    const res = await call(GET, "deals/d_x", { cookies: { [ACCESS_COOKIE]: "at" } });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found", message: "Deal not found" } });
  });

  describe("token refresh", () => {
    it("on 401 refreshes once, retries with the new token and rotates the cookies", async () => {
      const { refresh_token } = await loginAs("client@aurum.dev");
      const res = await call(GET, "me", { cookies: { [ACCESS_COOKIE]: jwt(-60), [REFRESH_COOKIE]: refresh_token } });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ email: "client@aurum.dev" });
      const c = setCookies(res);
      expect(c[ACCESS_COOKIE]?.value).toBeTruthy();
      expect(c[REFRESH_COOKIE]?.value).toBeTruthy();
      expect(c[REFRESH_COOKIE]?.value).not.toBe(refresh_token);
    });

    it("refreshes up front when the access cookie is gone but a refresh token remains", async () => {
      const { refresh_token } = await loginAs("olivia@aurum.dev");
      const me = spyUpstream("get", "/me", (req) =>
        req.headers.get("authorization") ? HttpResponse.json({ ok: true }) : HttpResponse.json({ error: { code: "unauthorized" } }, { status: 401 }),
      );
      const res = await call(GET, "me", { cookies: { [REFRESH_COOKIE]: refresh_token } });
      expect(res.status).toBe(200);
      expect(me).toHaveLength(1); // no wasted unauthenticated round-trip
      expect(me[0]!.headers.get("authorization")).toMatch(/^Bearer .+/);
      expect(setCookies(res)[ACCESS_COOKIE]?.value).toBeTruthy();
    });

    it("retries only once: a second 401 is returned as-is", async () => {
      const { refresh_token } = await loginAs("client@aurum.dev");
      const me = spyUpstream("get", "/me", () => HttpResponse.json({ error: { code: "unauthorized", message: "nope" } }, { status: 401 }));
      const res = await call(GET, "me", { cookies: { [ACCESS_COOKIE]: "stale", [REFRESH_COOKIE]: refresh_token } });
      expect(me).toHaveLength(2);
      expect(res.status).toBe(401);
      // The refresh itself succeeded, so the rotated pair must still be stored (the old one is burnt).
      expect(setCookies(res)[REFRESH_COOKIE]?.value).not.toBe(refresh_token);
    });

    it("clears every auth cookie when the refresh token is rejected", async () => {
      const res = await call(GET, "me", { cookies: { [ACCESS_COOKIE]: jwt(-60), [REFRESH_COOKIE]: "revoked", [SESSION_COOKIE]: "hint" } });
      expect(res.status).toBe(401);
      expect(await res.json()).toMatchObject({ error: { code: "unauthorized" } });
      const c = setCookies(res);
      for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE]) expect(c[name]?.attrs).toContain("max-age=0");
    });

    it("does not try to refresh (or touch cookies) for anonymous requests", async () => {
      const refresh = spyUpstream("post", "/auth/refresh", () => HttpResponse.json({}));
      const res = await call(GET, "me");
      expect(res.status).toBe(401);
      expect(refresh).toHaveLength(0);
      expect(res.headers.getSetCookie()).toEqual([]);
    });
  });
});

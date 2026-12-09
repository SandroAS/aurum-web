import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { freshDb } from "@/test/utils";
import { APP, cookieHeader, cookieJar, jwt, loginAs, sessionCookieFor, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { POST as refreshRoute } from "@/app/api/auth/refresh/route";
import { config, middleware } from "./middleware";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const refreshCalls: Request[] = [];

/**
 * The middleware refreshes by calling our own BFF route over HTTP. Wire that
 * call to the real route handler (which talks to the contract mock API), so
 * the whole rotation path runs end to end.
 */
beforeEach(() => {
  freshDb();
  refreshCalls.length = 0;
  const realFetch = globalThis.fetch; // already patched by MSW at this point
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (new URL(url).pathname !== "/api/auth/refresh") return realFetch(input, init);
    const req = new Request(input, init);
    refreshCalls.push(req);
    const jar = Object.fromEntries((req.headers.get("cookie") ?? "").split("; ").filter(Boolean).map((c) => c.split("=") as [string, string]));
    vi.mocked(cookies).mockResolvedValue(cookieJar(jar) as unknown as Awaited<ReturnType<typeof cookies>>);
    return refreshRoute();
  });
});
afterEach(() => vi.restoreAllMocks());

/**
 * Under jsdom the global `Headers` is not the class undici uses for `Request#headers`,
 * and `NextResponse.next({ request: { headers } })` checks `instanceof Headers`.
 * Expose the request headers as a global `Headers` (one stable instance, so the
 * cookies the middleware rewrites are the ones it forwards) — as on the edge runtime.
 */
class EdgeLikeRequest extends NextRequest {
  get headers(): Headers {
    const self = this as unknown as { _headers?: Headers };
    return (self._headers ??= new Headers(super.headers));
  }
}

function visit(path: string, values: Record<string, string> = {}) {
  const headers = new Headers();
  if (Object.keys(values).length) headers.set("cookie", cookieHeader(values));
  return middleware(new EdgeLikeRequest(new URL(path, APP), { headers }));
}

/** A signed-in browser: real tokens from the mock API + the session hint cookie. */
async function signedIn(email: string, access?: string) {
  const tokens = await loginAs(email);
  return { [ACCESS_COOKIE]: access ?? tokens.access_token, [REFRESH_COOKIE]: tokens.refresh_token, [SESSION_COOKIE]: sessionCookieFor(email) };
}

const location = (res: Response) => {
  const l = res.headers.get("location");
  return l ? new URL(l).pathname + new URL(l).search : null;
};
const passesThrough = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("middleware: route protection", () => {
  it("sends anonymous visitors to /login and remembers where they were going", async () => {
    const res = await visit("/account/offers?tab=open");
    expect(res.status).toBe(307);
    expect(location(res)).toBe(`/login?next=${encodeURIComponent("/account/offers?tab=open")}`);
  });

  it("treats a session hint without a refresh token as signed out", async () => {
    const res = await visit("/agent", { [SESSION_COOKIE]: sessionCookieFor("olivia@aurum.dev") });
    expect(location(res)).toBe("/login?next=%2Fagent");
  });

  it.each([
    ["client@aurum.dev", "/account/favorites"],
    ["olivia@aurum.dev", "/agent/pipeline"],
    ["broker@aurum.dev", "/broker/ledger"],
    ["broker@aurum.dev", "/agent/pipeline"], // brokers can also work as agents
    ["manager@aurum.dev", "/manage"],
  ])("lets %s into %s", async (email, path) => {
    const res = await visit(path, await signedIn(email));
    expect(passesThrough(res)).toBe(true);
    expect(refreshCalls).toHaveLength(0);
  });

  it.each([
    ["client@aurum.dev", "/agent", "/account"],
    ["olivia@aurum.dev", "/broker/commissions", "/agent"],
    ["manager@aurum.dev", "/account", "/manage"],
    ["client@aurum.dev", "/manage/leases", "/account"],
  ])("sends %s away from %s to their own home %s", async (email, path, home) => {
    const res = await visit(path, await signedIn(email));
    expect(location(res)).toBe(home);
  });

  it("matches areas by path segment, not by string prefix", async () => {
    // "/agents" is the public agent directory, not the "/agent" workspace.
    expect(passesThrough(await visit("/agents/olivia-laurent"))).toBe(true);
    expect(passesThrough(await visit("/accounts-faq"))).toBe(true);
  });

  it("exports a matcher that covers every protected area and /login", () => {
    expect(config.matcher).toEqual(expect.arrayContaining(["/account/:path*", "/agent/:path*", "/broker/:path*", "/manage/:path*", "/login"]));
  });
});

describe("middleware: /login", () => {
  it("lets signed-out visitors see the login page", async () => {
    expect(passesThrough(await visit("/login?next=/agent"))).toBe(true);
  });

  it("bounces a signed-in user to ?next when it is a local path", async () => {
    const res = await visit("/login?next=/agent/offers", await signedIn("olivia@aurum.dev"));
    expect(location(res)).toBe("/agent/offers");
  });

  it.each(["https://evil.test/phish", "//evil.test", "/\\evil.test", "javascript:alert(1)"])("ignores an off-site next=%s (open redirect)", async (next) => {
    const res = await visit(`/login?next=${encodeURIComponent(next)}`, await signedIn("olivia@aurum.dev"));
    const target = new URL(res.headers.get("location")!);
    expect(target.origin).toBe(APP);
    expect(target.pathname).toBe("/agent");
  });
});

describe("middleware: proactive refresh", () => {
  it("refreshes an expiring access token before rendering and forwards the new cookies both ways", async () => {
    const cookies = await signedIn("olivia@aurum.dev", jwt(10, "AGENT"));
    const res = await visit("/agent", cookies);

    expect(refreshCalls).toHaveLength(1);
    expect(refreshCalls[0]!.method).toBe("POST");
    expect(refreshCalls[0]!.headers.get("cookie")).toContain(`${REFRESH_COOKIE}=${cookies[REFRESH_COOKIE]}`);

    expect(passesThrough(res)).toBe(true);
    // To the browser:
    const browser = setCookies(res);
    expect(browser[ACCESS_COOKIE]?.value).toBeTruthy();
    expect(browser[REFRESH_COOKIE]?.value).not.toBe(cookies[REFRESH_COOKIE]);
    // To this render (server components read the rotated token via cookies()):
    const forwarded = res.headers.get("x-middleware-request-cookie") ?? "";
    expect(forwarded).toContain(`${ACCESS_COOKIE}=${browser[ACCESS_COOKIE]!.value}`);
  });

  it("refreshes when the access cookie is missing entirely", async () => {
    const { [ACCESS_COOKIE]: _drop, ...rest } = await signedIn("client@aurum.dev");
    const res = await visit("/account", rest);
    expect(refreshCalls).toHaveLength(1);
    expect(setCookies(res)[ACCESS_COOKIE]?.value).toBeTruthy();
  });

  it("sends the user to /login?expired=1 when the refresh token is no longer valid", async () => {
    const res = await visit("/manage/leases?page=2", {
      [ACCESS_COOKIE]: jwt(-1, "PROPERTY_MANAGER"),
      [REFRESH_COOKIE]: "revoked",
      [SESSION_COOKIE]: sessionCookieFor("manager@aurum.dev"),
    });
    const target = new URL(res.headers.get("location")!);
    expect(target.pathname).toBe("/login");
    expect(target.searchParams.get("next")).toBe("/manage/leases?page=2");
    expect(target.searchParams.get("expired")).toBe("1");
  });

  it("treats a network failure during refresh as an expired session", async () => {
    const cookies = await signedIn("olivia@aurum.dev", jwt(-1, "AGENT"));
    vi.mocked(globalThis.fetch).mockRejectedValueOnce(new TypeError("fetch failed"));
    const res = await visit("/agent", cookies);
    expect(new URL(res.headers.get("location")!).searchParams.get("expired")).toBe("1");
  });
});

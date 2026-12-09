import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { cookies } from "next/headers";
import { server } from "@/mocks/node";
import { freshDb } from "@/test/utils";
import { API, cookieJar, loginAs, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { refreshTokens } from "@/lib/auth/refresh";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const withCookies = (values: Record<string, string | undefined>) =>
  vi.mocked(cookies).mockResolvedValue(cookieJar(values) as unknown as Awaited<ReturnType<typeof cookies>>);

function expectCleared(res: Response) {
  const c = setCookies(res);
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE]) expect(c[name]?.attrs).toContain("max-age=0");
}

beforeEach(() => freshDb());

describe("POST /api/auth/logout", () => {
  it("revokes the refresh token upstream and clears the cookies", async () => {
    const { refresh_token } = await loginAs("client@aurum.dev");
    withCookies({ [REFRESH_COOKIE]: refresh_token });
    const res = await POST();
    expect(res.status).toBe(204);
    expectCleared(res);
    expect(await refreshTokens(refresh_token)).toBeNull(); // really revoked
  });

  it("still clears local cookies when the API is unreachable", async () => {
    server.use(http.post(`${API}/auth/logout`, () => HttpResponse.error()));
    withCookies({ [REFRESH_COOKIE]: "rt" });
    const res = await POST();
    expect(res.status).toBe(204);
    expectCleared(res);
  });

  it("does not call the API when there is no refresh cookie", async () => {
    const upstream = vi.fn();
    server.use(http.post(`${API}/auth/logout`, () => (upstream(), new HttpResponse(null, { status: 204 }))));
    withCookies({});
    const res = await POST();
    expect(res.status).toBe(204);
    expect(upstream).not.toHaveBeenCalled();
    expectCleared(res);
  });
});

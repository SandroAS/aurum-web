import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookies } from "next/headers";
import { freshDb } from "@/test/utils";
import { cookieJar, loginAs, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const withCookies = (values: Record<string, string | undefined>) =>
  vi.mocked(cookies).mockResolvedValue(cookieJar(values) as unknown as Awaited<ReturnType<typeof cookies>>);

beforeEach(() => freshDb());

describe("POST /api/auth/refresh", () => {
  it("rotates the token pair into fresh cookies", async () => {
    const { refresh_token } = await loginAs("olivia@aurum.dev");
    withCookies({ [REFRESH_COOKIE]: refresh_token });
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const c = setCookies(res);
    expect(c[ACCESS_COOKIE]?.value).toBeTruthy();
    expect(c[REFRESH_COOKIE]?.value).toBeTruthy();
    expect(c[REFRESH_COOKIE]?.value).not.toBe(refresh_token);
    expect(c[SESSION_COOKIE]).toBeUndefined(); // the hint is untouched by a rotation
  });

  it("rejects a replayed refresh token and clears the session", async () => {
    const { refresh_token } = await loginAs("olivia@aurum.dev");
    withCookies({ [REFRESH_COOKIE]: refresh_token });
    await POST();
    const replay = await POST();
    expect(replay.status).toBe(401);
    expect(await replay.json()).toEqual({ error: { code: "unauthorized", message: "Session expired" } });
    expect(setCookies(replay)[REFRESH_COOKIE]?.attrs).toContain("max-age=0");
  });

  it("returns 401 without a refresh cookie", async () => {
    withCookies({});
    const res = await POST();
    expect(res.status).toBe(401);
    expect(setCookies(res)[ACCESS_COOKIE]?.attrs).toContain("max-age=0");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookies } from "next/headers";
import { freshDb } from "@/test/utils";
import { cookieJar, sessionCookieFor } from "@/test/bff";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { GET } from "./route";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const withCookies = (values: Record<string, string | undefined>) =>
  vi.mocked(cookies).mockResolvedValue(cookieJar(values) as unknown as Awaited<ReturnType<typeof cookies>>);

beforeEach(() => freshDb());

describe("GET /api/auth/session", () => {
  it("returns the non-secret session hint, uncached", async () => {
    withCookies({ [SESSION_COOKIE]: sessionCookieFor("broker@aurum.dev") });
    const res = await GET();
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { user } = await res.json();
    expect(user).toMatchObject({ email: "broker@aurum.dev", role: "BROKER_ADMIN", name: "Victoria Sterling" });
    expect(Object.keys(user).sort()).toEqual(["avatar_url", "email", "id", "name", "org", "role"]);
  });

  it.each([["no cookie", undefined], ["a tampered cookie", "eyJub3QiOiJ2YWxpZCJ9"]])("returns user: null for %s", async (_l, value) => {
    withCookies({ [SESSION_COOKIE]: value });
    expect(await (await GET()).json()).toEqual({ user: null });
  });
});

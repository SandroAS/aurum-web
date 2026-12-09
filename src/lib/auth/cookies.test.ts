import { describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { User } from "@/lib/api/types";
import { jwt, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "./constants";
import { clearAuthCookies, setAuthCookies } from "./cookies";
import { decodeSession } from "./session";

vi.mock("server-only", () => ({}));

const user = { id: "u_1", name: "Olivia Laurent", email: "olivia@aurum.dev", role: "AGENT", avatar_url: null, organization: null } as unknown as User;

describe("auth cookies", () => {
  it("sets httpOnly, SameSite=Lax cookies; access cookie lives as long as the JWT", () => {
    const res = NextResponse.json({});
    setAuthCookies(res, { access_token: jwt(900), refresh_token: "rt" }, user);
    const c = setCookies(res);

    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE]) {
      expect(c[name]?.attrs).toContain("httponly");
      expect(c[name]?.attrs).toContain("samesite=lax");
      expect(c[name]?.attrs).toContain("path=/");
    }
    const accessMaxAge = Number(/max-age=(\d+)/.exec(c[ACCESS_COOKIE]!.attrs)![1]);
    expect(accessMaxAge).toBeGreaterThan(890);
    expect(accessMaxAge).toBeLessThanOrEqual(900);
    expect(c[REFRESH_COOKIE]).toMatchObject({ value: "rt" });
    expect(c[REFRESH_COOKIE]!.attrs).toContain(`max-age=${7 * 24 * 3600}`);
    expect(decodeSession(c[SESSION_COOKIE]!.value)).toMatchObject({ id: "u_1", role: "AGENT" });
  });

  it("is not Secure outside production, so local http works", () => {
    const res = NextResponse.json({});
    setAuthCookies(res, { access_token: jwt(900), refresh_token: "rt" });
    expect(setCookies(res)[ACCESS_COOKIE]!.attrs).not.toContain("secure");
  });

  it("never sets a sub-minute access cookie and falls back to 15 min for opaque tokens", () => {
    const nearlyExpired = NextResponse.json({});
    setAuthCookies(nearlyExpired, { access_token: jwt(5), refresh_token: "rt" });
    expect(setCookies(nearlyExpired)[ACCESS_COOKIE]!.attrs).toContain("max-age=60");

    const opaque = NextResponse.json({});
    setAuthCookies(opaque, { access_token: "opaque", refresh_token: "rt" });
    expect(setCookies(opaque)[ACCESS_COOKIE]!.attrs).toContain("max-age=900");
  });

  it("leaves the session hint alone when rotating tokens without a user", () => {
    const res = NextResponse.json({});
    setAuthCookies(res, { access_token: jwt(900), refresh_token: "rt" });
    expect(setCookies(res)[SESSION_COOKIE]).toBeUndefined();
  });

  it("clears all three cookies", () => {
    const res = NextResponse.json({});
    clearAuthCookies(res);
    const c = setCookies(res);
    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE]) {
      expect(c[name]?.value).toBe("");
      expect(c[name]?.attrs).toContain("max-age=0");
    }
  });
});

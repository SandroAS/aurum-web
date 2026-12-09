import { describe, expect, it, vi, afterEach } from "vitest";
import type { User } from "@/lib/api/types";
import { decodeSession, encodeSession, isExpiringSoon, safeNextPath, tokenExpiresAt } from "./session";
import { jwt } from "@/test/bff";

const user = {
  id: "u_1",
  name: "Zoë Müller-Šťastná",
  email: "zoe@aurum.dev",
  role: "AGENT",
  avatar_url: null,
  organization: { name: "Aurum Beverly Hills" },
} as unknown as User;

afterEach(() => vi.useRealTimers());

describe("session hint cookie", () => {
  it("round-trips only the non-secret fields, including non-ASCII names", () => {
    const encoded = encodeSession(user);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/); // cookie-safe base64url, no padding
    expect(decodeSession(encoded)).toEqual({
      id: "u_1",
      name: "Zoë Müller-Šťastná",
      email: "zoe@aurum.dev",
      role: "AGENT",
      avatar_url: null,
      org: "Aurum Beverly Hills",
    });
  });

  it("maps a user without an organization to org: null", () => {
    expect(decodeSession(encodeSession({ ...user, organization: null }))?.org).toBeNull();
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["not base64 json", "%%%garbage"],
    ["json without id/role", btoa(JSON.stringify({ name: "x" }))],
  ])("rejects a %s cookie", (_label, value) => {
    expect(decodeSession(value)).toBeNull();
  });
});

describe("token expiry", () => {
  it("reads exp from a JWT payload in milliseconds", () => {
    vi.useFakeTimers({ now: new Date("2026-01-01T00:00:00Z") });
    expect(tokenExpiresAt(jwt(600))).toBe(Date.parse("2026-01-01T00:10:00Z"));
  });

  it.each([null, undefined, "", "opaque-token", "a.%%%.c", `x.${btoa(JSON.stringify({ sub: "1" }))}.y`])("returns null for %s", (t) => {
    expect(tokenExpiresAt(t)).toBeNull();
  });

  it("treats tokens inside the 30s skew window as expiring", () => {
    expect(isExpiringSoon(jwt(3600))).toBe(false);
    expect(isExpiringSoon(jwt(20))).toBe(true);
    expect(isExpiringSoon(jwt(-60))).toBe(true);
    expect(isExpiringSoon(jwt(120), 180_000)).toBe(true);
  });

  it("treats a missing token as expiring, but an opaque token as valid (the API decides)", () => {
    expect(isExpiringSoon(undefined)).toBe(true);
    expect(isExpiringSoon("opaque-token")).toBe(false);
  });
});

describe("safeNextPath (post-login redirect target)", () => {
  it.each(["/agent", "/account/offers?tab=open", "/listing/x#gallery"])("keeps the same-origin path %s", (p) => {
    expect(safeNextPath(p)).toBe(p);
  });

  it.each([null, undefined, "", "agent", "https://evil.test", "//evil.test/x", "/\\evil.test", "javascript:alert(1)"])("rejects %s", (p) => {
    expect(safeNextPath(p)).toBeNull();
  });
});

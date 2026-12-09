import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { freshDb } from "@/test/utils";
import { API, APP, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { decodeSession } from "@/lib/auth/session";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

const login = (body: unknown) =>
  POST(new Request(`${APP}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => freshDb());

describe("POST /api/auth/login", () => {
  it.each([
    ["broker@aurum.dev", "BROKER_ADMIN", "/broker"],
    ["olivia@aurum.dev", "AGENT", "/agent"],
    ["manager@aurum.dev", "PROPERTY_MANAGER", "/manage"],
    ["client@aurum.dev", "CLIENT", "/account"],
  ])("signs in %s and points them to their home", async (email, role, home) => {
    const res = await login({ email, password: "Aurum!2026" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ user: { email, role }, home });
    expect(decodeSession(setCookies(res)[SESSION_COOKIE]?.value)).toMatchObject({ email, role });
  });

  it("keeps the tokens in httpOnly cookies and out of the JSON body", async () => {
    const res = await login({ email: "client@aurum.dev", password: "Aurum!2026" });
    const raw = await res.text();
    expect(raw).not.toMatch(/access_token|refresh_token/);
    const c = setCookies(res);
    expect(c[ACCESS_COOKIE]?.value.split(".")).toHaveLength(3);
    expect(c[REFRESH_COOKIE]?.value).toBeTruthy();
    expect(c[ACCESS_COOKIE]?.attrs).toContain("httponly");
  });

  it.each([
    ["a malformed email", { email: "nope", password: "x" }],
    ["an empty password", { email: "client@aurum.dev", password: "" }],
    ["a non-JSON body", "email=client@aurum.dev"],
  ])("rejects %s with a 422 envelope without calling the API", async (_label, body) => {
    const upstream = vi.fn();
    server.use(http.post(`${API}/auth/login`, () => (upstream(), HttpResponse.json({}))));
    const res = await login(body);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: { code: "validation_error", message: "Enter a valid email and password" } });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("passes the API's 401 envelope through and sets no cookies", async () => {
    const res = await login({ email: "client@aurum.dev", password: "wrong" });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: "unauthorized", message: "Invalid email or password" } });
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("falls back to an internal_error envelope when the API answers with garbage", async () => {
    server.use(http.post(`${API}/auth/login`, () => new HttpResponse("<html>Bad gateway</html>", { status: 502 })));
    const res = await login({ email: "client@aurum.dev", password: "Aurum!2026" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: { code: "internal_error", message: "Login failed" } });
  });

  it("treats a 200 without tokens as a failure", async () => {
    server.use(http.post(`${API}/auth/login`, () => HttpResponse.json({ user: {} })));
    const res = await login({ email: "client@aurum.dev", password: "Aurum!2026" });
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(await res.json()).not.toHaveProperty("home");
  });
});

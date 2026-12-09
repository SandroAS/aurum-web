import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { freshDb } from "@/test/utils";
import { API, APP, setCookies } from "@/test/bff";
import { ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { decodeSession } from "@/lib/auth/session";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

const register = (body: unknown) =>
  POST(new Request(`${APP}/api/auth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

beforeEach(() => freshDb());

describe("POST /api/auth/register", () => {
  it("creates a client account, signs it in and sends it to /account", async () => {
    const res = await register({ name: "Ada Lovelace", email: "ada@example.com", password: "correct-horse" });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ user: { email: "ada@example.com", role: "CLIENT" }, home: "/account" });
    const c = setCookies(res);
    expect(c[ACCESS_COOKIE]?.value).toBeTruthy();
    expect(decodeSession(c[SESSION_COOKIE]?.value)).toMatchObject({ name: "Ada Lovelace", role: "CLIENT" });
  });

  it("always registers as CLIENT, ignoring a role smuggled into the body", async () => {
    let sent: Record<string, unknown> = {};
    server.use(
      http.post(`${API}/auth/register`, async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ error: { code: "conflict", message: "x" } }, { status: 409 });
      }),
    );
    await register({ name: "Eve", email: "eve@example.com", password: "12345678", role: "BROKER_ADMIN" });
    expect(sent).toEqual({ name: "Eve", email: "eve@example.com", password: "12345678", role: "CLIENT" });
  });

  it("returns per-field validation details", async () => {
    const res = await register({ name: "A", email: "bad", password: "short" });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
    expect(Object.keys(body.error.details).sort()).toEqual(["email", "name", "password"]);
  });

  it("passes a 409 conflict through for an existing email", async () => {
    const res = await register({ name: "Charlotte", email: "client@aurum.dev", password: "long-enough" });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: "conflict" } });
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});

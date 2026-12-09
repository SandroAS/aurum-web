import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("upstreamFetch / apiUrl", () => {
  it("joins paths onto API_URL with exactly one slash", async () => {
    const { apiUrl } = await import("./upstream");
    expect(apiUrl("/me")).toBe("http://api.test/api/v1/me");
    expect(apiUrl("me")).toBe("http://api.test/api/v1/me");
  });

  it("goes over the network when mocking is off", async () => {
    server.use(http.get("http://api.test/api/v1/health", () => HttpResponse.json({ via: "network" })));
    const { upstreamFetch } = await import("./upstream");
    const res = await upstreamFetch(new Request("http://api.test/api/v1/health"));
    expect(await res.json()).toEqual({ via: "network" });
  });

  it("resolves in-process against the contract handlers in mock mode, applying init", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "true");
    vi.stubEnv("API_URL", "http://unreachable.invalid/api/v1/");
    const { upstreamFetch, apiUrl } = await import("./upstream");
    expect(apiUrl("/x")).toBe("http://unreachable.invalid/api/v1/x"); // trailing slash trimmed
    const res = await upstreamFetch(new Request(apiUrl("/health")), { method: "GET" });
    expect(await res.json()).toMatchObject({ status: "ok" });
    const missing = await upstreamFetch(new Request(apiUrl("/nope")));
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: { code: "not_found", message: "No mock for GET /api/v1/nope" } });
  });
});

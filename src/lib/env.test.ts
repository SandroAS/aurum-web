import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("env", () => {
  it("normalises URLs and defaults to local development", async () => {
    vi.stubEnv("API_URL", undefined as unknown as string);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://aurum.example/");
    vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", undefined as unknown as string);
    const env = await import("./env");
    expect(env.API_URL).toBe("http://localhost:4000/api/v1");
    expect(env.SITE_URL).toBe("https://aurum.example");
    expect(env.API_MOCKING).toBe(false);
    expect(env.STRIPE_PK).toBe("");
  });

  it("enables mocking only for the exact string 'true'", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "true");
    expect((await import("./env")).API_MOCKING).toBe(true);
  });
});

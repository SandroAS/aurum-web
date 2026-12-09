import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshDb } from "@/test/utils";
import { loginAs } from "@/test/bff";
import { tokenExpiresAt } from "./session";
import { refreshTokens } from "./refresh";

vi.mock("server-only", () => ({}));

beforeEach(() => freshDb());

describe("refreshTokens", () => {
  it("exchanges a refresh token for a rotated pair", async () => {
    const { refresh_token } = await loginAs("client@aurum.dev");
    const next = await refreshTokens(refresh_token);
    expect(next?.access_token).toBeTruthy();
    expect(next?.refresh_token).not.toBe(refresh_token);
    expect(tokenExpiresAt(next!.access_token)).toBeGreaterThan(Date.now());
  });

  it("returns null once the token has been rotated (replay) or is unknown", async () => {
    const { refresh_token } = await loginAs("client@aurum.dev");
    await refreshTokens(refresh_token);
    expect(await refreshTokens(refresh_token)).toBeNull();
    expect(await refreshTokens("not-a-token")).toBeNull();
  });
});

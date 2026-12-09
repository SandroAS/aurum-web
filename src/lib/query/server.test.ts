import { describe, expect, it, vi } from "vitest";
import { getServerQueryClient } from "./server";

vi.mock("server-only", () => ({}));

describe("getServerQueryClient", () => {
  it("does not retry and keeps prefetched data fresh for 30s", () => {
    const qc = getServerQueryClient();
    expect(qc.getDefaultOptions().queries).toMatchObject({ staleTime: 30_000, retry: false });
  });
});

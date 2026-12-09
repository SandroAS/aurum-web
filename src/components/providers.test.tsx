import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/errors";
import { Providers } from "./providers";
import { stubMatchMedia } from "@/test/bff";

beforeAll(stubMatchMedia);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

function grabClient() {
  let client!: QueryClient;
  function Probe() {
    client = useQueryClient();
    return <p>ready</p>;
  }
  render(
    <Providers>
      <Probe />
    </Providers>,
  );
  return client;
}

describe("Providers", () => {
  it("renders children inside the app providers", () => {
    grabClient();
    expect(screen.getByText("ready")).toBeInTheDocument();
  });

  it("retries transient failures but never client errors", () => {
    const retry = grabClient().getDefaultOptions().queries!.retry as (n: number, e: unknown) => boolean;
    expect(retry(0, new ApiError(503, undefined))).toBe(true);
    expect(retry(0, new ApiError(0, undefined))).toBe(true); // network blip
    expect(retry(0, new TypeError("fetch failed"))).toBe(true);
    expect(retry(2, new ApiError(503, undefined))).toBe(false); // gives up after two retries
    expect(retry(0, new ApiError(404, undefined))).toBe(false);
    expect(retry(0, new ApiError(422, undefined))).toBe(false);
  });

  it("shares one QueryClient across mounts in the browser", () => {
    expect(grabClient()).toBe(grabClient());
  });
});

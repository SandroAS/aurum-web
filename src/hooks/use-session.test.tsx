import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { proxyAs } from "@/test/utils";
import type { SessionHint } from "@/lib/auth/session";
import { qk } from "@/lib/query-keys";
import { useLogout, useSession } from "./use-session";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => vi.clearAllMocks());

describe("useSession", () => {
  it("loads the session hint from the BFF", async () => {
    proxyAs("olivia@aurum.dev");
    const { wrapper } = setup();
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toMatchObject({ email: "olivia@aurum.dev", role: "AGENT" });
  });

  it("resolves to null for anonymous visitors", async () => {
    proxyAs(null);
    const { wrapper } = setup();
    const { result } = renderHook(() => useSession(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("uses the server-provided hint without a request (no flash of signed-out UI)", () => {
    const fetchSpy = vi.fn();
    server.use(http.get("*/api/auth/session", () => (fetchSpy(), HttpResponse.json({ user: null }))));
    const hint = { id: "u", name: "Charlotte Hayes", email: "client@aurum.dev", role: "CLIENT", avatar_url: null, org: null } satisfies SessionHint;
    const { wrapper } = setup();
    const { result } = renderHook(() => useSession(hint), { wrapper });
    expect(result.current.data).toEqual(hint);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("useLogout", () => {
  it("revokes the session, drops all cached user data and goes home", async () => {
    const logout = vi.fn();
    server.use(http.post("*/api/auth/logout", () => (logout(), new HttpResponse(null, { status: 204 }))));
    const { client, wrapper } = setup();
    client.setQueryData(qk.myOffers, [{ id: "private" }]);
    const { result } = renderHook(() => useLogout(), { wrapper });

    await act(() => result.current());

    expect(logout).toHaveBeenCalledOnce();
    expect(client.getQueryData(qk.myOffers)).toBeUndefined();
    expect(router.push).toHaveBeenCalledWith("/");
    expect(router.refresh).toHaveBeenCalled();
  });
});

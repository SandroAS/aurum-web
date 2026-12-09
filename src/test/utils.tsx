import type { ReactElement, ReactNode } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { getResponse, http } from "msw";
import { handlers, bearerFor } from "@/mocks/handlers";
import { resetDb } from "@/mocks/db";
import { server } from "@/mocks/node";

/**
 * Route browser-client calls (`/api/proxy/*`) straight to the contract
 * handlers, acting as `email` — this mimics the BFF without Next running.
 */
export function proxyAs(email: string | null) {
  server.use(
    http.all("*/api/proxy/*", async ({ request }) => {
      const url = new URL(request.url);
      const target = new URL(url.pathname.replace(/^\/api\/proxy/, "/api/v1") + url.search, "http://api.test");
      const headers = new Headers(request.headers);
      if (email) headers.set("authorization", bearerFor(email).Authorization);
      const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer();
      const res = await getResponse(handlers, new Request(target, { method: request.method, headers, body }));
      return res ?? new Response(null, { status: 404 });
    }),
    http.get("*/api/auth/session", () => {
      if (!email) return Response.json({ user: null });
      return Response.json({ user: { id: "test", name: "Test User", email, role: email.startsWith("client") || email.startsWith("tenant") ? "CLIENT" : "AGENT", avatar_url: null, org: null } });
    }),
  );
}

export function freshDb() {
  resetDb();
}

export function renderWithProviders(
  ui: ReactElement,
  { searchParams, onUrlUpdate, ...options }: RenderOptions & { searchParams?: string | Record<string, string>; onUrlUpdate?: OnUrlUpdateFunction } = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
          {children}
        </NuqsTestingAdapter>
      </QueryClientProvider>
    );
  }
  return { client, ...render(ui, { wrapper: Wrapper, ...options }) };
}

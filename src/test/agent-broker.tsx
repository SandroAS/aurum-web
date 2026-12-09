import type { ReactElement } from "react";
import type * as Recharts from "recharts";
import { configure, screen, within } from "@testing-library/react";
import { http, HttpResponse, type HttpHandler } from "msw";
import { onTestFinished } from "vitest";
import { Toaster, toast } from "sonner";
import { server } from "@/mocks/node";
import { freshDb, proxyAs, renderWithProviders } from "./utils";

// findBy*/waitFor default to 1s, too tight when the full suite saturates the CPU.
configure({ asyncUtilTimeout: 4000 });

export const AGENT = "olivia@aurum.dev";
export const BROKER = "broker@aurum.dev";

/** Reset the mock world and render `ui` signed in as `email`, with a live toast region. */
export function renderAs(
  email: string,
  ui: ReactElement,
  { handlers = [], arrange, ...options }: NonNullable<Parameters<typeof renderWithProviders>[1]> & { handlers?: HttpHandler[]; arrange?: () => void } = {},
) {
  freshDb();
  arrange?.(); // tweak the fresh mock world (e.g. push extra rows) before the first request
  toast.dismiss(); // sonner keeps toasts in module state across tests
  proxyAs(email);
  if (handlers.length) server.use(...handlers);
  return renderWithProviders(
    <>
      {ui}
      <Toaster />
    </>,
    options,
  );
}

export type SentRequest = { method: string; path: string; search: string; body: unknown };

/**
 * Records every mutating call the browser makes to the BFF so tests can assert
 * on the exact request a user action produced (method, path and JSON body).
 */
export function recordRequests({ includeGets = false } = {}) {
  const sent: SentRequest[] = [];
  const listener = async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/proxy/") || (request.method === "GET" && !includeGets)) return;
    const text = await request.clone().text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      /* keep raw text */
    }
    sent.push({ method: request.method, path: url.pathname.replace("/api/proxy", ""), search: url.search, body });
  };
  server.events.on("request:start", listener);
  onTestFinished(() => server.events.removeListener("request:start", listener));
  return {
    sent,
    last: () => sent.at(-1),
    find: (method: string, path: string | RegExp) => sent.find((r) => r.method === method && (typeof path === "string" ? r.path === path : path.test(r.path))),
  };
}

/** Make one BFF endpoint fail with the API's error envelope. */
export function failWith(method: "get" | "post" | "patch" | "put" | "delete", path: string, status = 500, message = "Something broke upstream", code = "internal_error") {
  return http[method](`*/api/proxy${path}`, () => HttpResponse.json({ error: { code, message } }, { status }));
}

/** Override one BFF GET with a fixed JSON payload. */
export function respondWith(path: string, json: unknown) {
  return http.get(`*/api/proxy${path}`, () => new Response(JSON.stringify(json), { headers: { "content-type": "application/json" } }));
}

/**
 * `openapi-fetch` captures `globalThis.fetch` when the client is created — at
 * import time, before MSW patches it. Test files swap the browser client for
 * one that resolves `fetch` lazily so every call goes through MSW:
 *
 *   vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
 */
export async function browserApiMock() {
  const { createAurumClient } = await import("@/lib/api/client");
  return { api: createAurumClient({ baseUrl: `${window.location.origin}/api/proxy`, fetch: (req) => globalThis.fetch(req) }) };
}

/** `next/image` without the loader: a plain <img>. */
export const nextImageMock = {
  default: ({ fill: _fill, priority: _priority, sizes: _sizes, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  ),
};

/** Find a toast by text inside sonner's live region (avoids clashing with identical on-page copy). */
export function findToast(text: string | RegExp) {
  return within(screen.getByRole("region", { name: /Notifications/ })).findByText(text);
}

/**
 * Recharts' ResponsiveContainer measures 0×0 in jsdom and renders nothing;
 * swap it for a passthrough so chart children mount.
 *
 *   vi.mock("recharts", (orig) => import("@/test/agent-broker").then((m) => m.rechartsMock(orig)));
 */
export async function rechartsMock(importOriginal: () => Promise<unknown>) {
  const mod = (await importOriginal()) as typeof Recharts;
  return { ...mod, ResponsiveContainer: ({ children }: { children: ReactElement }) => <div style={{ width: 800, height: 320 }}>{children}</div> };
}

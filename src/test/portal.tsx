import { act, configure, screen, waitFor } from "@testing-library/react";
import type { QueryClient } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { server } from "@/mocks/node";
import { qk } from "@/lib/query-keys";

// Portal tests render whole pages over MSW and run in parallel jsdom workers;
// give async UI headroom so a busy machine doesn't turn into a flaky suite.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

/** Wait until `useSession()` has resolved (to a user or to `null`), so client-only gates behave deterministically. */
export async function sessionLoaded(client: QueryClient) {
  await waitFor(() => expect(client.getQueryState(qk.session)?.status).toBe("success"));
}

export interface RecordedRequest {
  method: string;
  path: string;
  search: URLSearchParams;
  headers: Headers;
  body: unknown;
}

/**
 * Records every browser request the component sends (as seen on the wire,
 * i.e. `/api/proxy/*` before the BFF), so tests can assert the method, body
 * and headers — e.g. that a payment carries an `Idempotency-Key`.
 */
export function recordRequests() {
  const calls: RecordedRequest[] = [];
  const pending: Promise<void>[] = [];
  const listener = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/proxy")) return;
    const entry: RecordedRequest = { method: request.method, path: url.pathname.replace(/^\/api\/proxy/, ""), search: url.searchParams, headers: new Headers(request.headers), body: undefined };
    calls.push(entry);
    if (!["GET", "HEAD"].includes(request.method)) {
      pending.push(
        request
          .clone()
          .text()
          .then((t) => {
            try {
              entry.body = t ? JSON.parse(t) : undefined;
            } catch {
              entry.body = t;
            }
          }),
      );
    }
  };
  server.events.on("request:start", listener);
  return {
    calls,
    /** Mutating requests (non-GET) to a path matching `pattern`, with bodies resolved. */
    async writes(pattern?: RegExp) {
      await Promise.all(pending);
      return calls.filter((c) => c.method !== "GET" && (!pattern || pattern.test(c.path)));
    },
    reads(pattern?: RegExp) {
      return calls.filter((c) => c.method === "GET" && (!pattern || pattern.test(c.path)));
    },
    stop: () => server.events.removeListener("request:start", listener),
  };
}

/**
 * Stand-in for `@/lib/api/browser`. openapi-fetch captures `globalThis.fetch`
 * when the client is created (at import time), i.e. before MSW's
 * `server.listen()` patches it in `beforeAll` — so the real singleton would
 * bypass the mock network. This builds the same client with a late-bound fetch.
 *
 *   vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
 */
export async function browserApiModule() {
  const { createAurumClient } = await import("@/lib/api/client");
  return { api: createAurumClient({ baseUrl: `${window.location.origin}/api/proxy`, fetch: (req) => globalThis.fetch(req) }) };
}

/** The shadcn <Card> whose <CardTitle> (an h3) reads `title`. */
export function cardByTitle(title: string | RegExp) {

  const card = screen.getByRole("heading", { level: 3, name: title }).closest<HTMLElement>("[data-slot=card]");
  if (!card) throw new Error(`No card titled ${String(title)}`);
  return card;
}

/**
 * Pin `Date` (only — timers stay real so React Query/MSW keep working) to the
 * seed's "now", so countdowns and relative dates don't drift with the calendar.
 */
export function freezeDate(at: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at);
}

/** A <StatCard> by its label (labels are rendered uppercase-styled <p>s inside a card). */
export function statCard(label: string) {
  const el = screen.getAllByText(label, { selector: "[data-slot=card] p" }).find((p) => p.closest("[data-slot=card]")?.firstElementChild?.contains(p));
  if (!el) throw new Error(`No stat card labelled ${label}`);
  return el.closest<HTMLElement>("[data-slot=card]")!;
}

// ---------------------------------------------------------------- MapLibre stand-in
type Bounds = [number, number, number, number];
interface MapStandInProps {
  children?: React.ReactNode;
  onLoad?: () => void;
  onMove?: () => void;
  onMoveEnd?: (e: { originalEvent?: unknown; target: ReturnType<typeof mapHandle> }) => void;
  onClick?: () => void;
  initialViewState?: unknown;
}

interface FakeMap {
  bounds: Bounds;
  zoom: number;
  props: MapStandInProps | null;
  fitBounds: ReturnType<typeof vi.fn>;
  easeTo: ReturnType<typeof vi.fn>;
  reset(): void;
  pan(bounds: Bounds, opts?: { zoom?: number; user?: boolean }): void;
}

/** What the fake map "shows"; tests move it with `map.pan()`. */
export const map: FakeMap = {
  bounds: [-125, 20, -65, 50] as Bounds,
  zoom: 4,
  props: null as MapStandInProps | null,
  fitBounds: vi.fn(),
  easeTo: vi.fn(),
  reset() {
    map.bounds = [-125, 20, -65, 50];
    map.zoom = 4;
    map.props = null;
    map.fitBounds.mockReset();
    map.easeTo.mockReset();
  },
  /** Simulate the user (or code, with `user: false`) panning/zooming to `bounds`. */
  pan(bounds: Bounds, { zoom = map.zoom, user = true } = {}) {
    map.bounds = bounds;
    map.zoom = zoom;
    act(() => {
      map.props?.onMove?.();
      map.props?.onMoveEnd?.({ originalEvent: user ? new MouseEvent("mouseup") : undefined, target: mapHandle() });
    });
  },
};

function mapHandle() {
  return {
    getBounds: () => ({ getWest: () => map.bounds[0], getSouth: () => map.bounds[1], getEast: () => map.bounds[2], getNorth: () => map.bounds[3] }),
    getZoom: () => map.zoom,
    fitBounds: map.fitBounds,
    easeTo: map.easeTo,
  };
}

/**
 * `vi.mock("react-map-gl/maplibre", () => import("@/test/portal").then((m) => m.mapLibreModule()))`
 * — WebGL doesn't exist in jsdom, so the map renders its markers into a plain div
 * and exposes the imperative API (`getBounds`, `fitBounds`, `easeTo`) the app uses.
 */
export async function mapLibreModule() {
  const React = await import("react");
  const MapStandIn = React.forwardRef<unknown, MapStandInProps>(function MapStandIn(props, ref) {
    map.props = props;
    React.useImperativeHandle(ref, mapHandle, []);
    React.useEffect(() => props.onLoad?.(), []); // eslint-disable-line react-hooks/exhaustive-deps
    return (
      <div data-testid="maplibre" onClick={props.onClick}>
        {props.children}
      </div>
    );
  });
  return {
    default: MapStandIn,
    Marker: ({ children }: { children?: React.ReactNode }) => <div data-testid="marker">{children}</div>,
    NavigationControl: () => null,
  };
}

/** Pretend the browser supports WebGL (MapLibre's requirement). Restore with vi.restoreAllMocks(). */
export function withWebGL() {
  return vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((kind: string) => (kind.startsWith("webgl") ? {} : null)) as never);
}

/** A browser without WebGL (jsdom's canvas would otherwise log "not implemented"). */
export function withoutWebGL() {
  return vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
}

/** A presented listing exactly as the contract API returns it to `email` (or anonymously). */
export async function fetchListing(slug: string, email?: string) {
  const { createAurumClient } = await import("@/lib/api/client");
  const { bearerFor } = await import("@/mocks/handlers");
  return createAurumClient({ baseUrl: "http://api.test/api/v1", headers: email ? bearerFor(email) : undefined }).listings.get(slug);
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MapPoint } from "@/lib/api/types";
import { map, withoutWebGL, withWebGL } from "@/test/portal";
import SearchMap, { type SearchMapProps } from "./search-map";

vi.mock("react-map-gl/maplibre", () => import("@/test/portal").then((m) => m.mapLibreModule()));

// `price_cents: null` marks a private exclusive; the pill must not reveal a price.
const pt = (id: string, lng: number, lat: number, price: number | null): MapPoint => ({ id, slug: `home-${id}`, price_cents: price as number, location: { lat, lng }, cover_url: null, beds: 5, baths: 6 });
const POINTS: MapPoint[] = [
  pt("a", -118.78, 34.03, 24_500_000_00), // Malibu …
  pt("b", -118.781, 34.031, 18_000_000_00), // … practically next door
  pt("c", -74.01, 40.72, 31_000_000_00), // Tribeca
  pt("d", -80.13, 25.79, null), // private exclusive, Miami
];

function renderMap(props: Partial<SearchMapProps> = {}) {
  const all: SearchMapProps = { points: POINTS, hoveredId: null, onHover: vi.fn(), bbox: [], searchAsMove: true, onBoundsChange: vi.fn(), ...props };
  return { ...render(<SearchMap {...all} />), props: all };
}

describe("<SearchMap />", () => {
  beforeEach(() => map.reset());
  afterEach(() => vi.restoreAllMocks());

  it("falls back gracefully without WebGL", async () => {
    withoutWebGL();
    renderMap();
    expect(await screen.findByText("The interactive map isn't available in this browser.")).toBeInTheDocument();
  });

  it("clusters nearby homes at country zoom and zooms into a cluster on click", async () => {
    withWebGL();
    renderMap();
    const cluster = await screen.findByRole("button", { name: "2 residences — zoom in" });
    expect(screen.getByRole("button", { name: "$31M — show details" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Private exclusive — show details" })).toHaveTextContent("Private");
    await userEvent.click(cluster);
    expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ center: [expect.closeTo(-118.78, 2), expect.closeTo(34.03, 2)], zoom: expect.any(Number) }));
  });

  it("shows individual price pills once zoomed in", async () => {
    withWebGL();
    renderMap();
    await screen.findByRole("button", { name: /residences — zoom in/ });
    map.pan([-118.8, 34.02, -118.76, 34.04], { zoom: 16 });
    expect(screen.getByRole("button", { name: "$24.5M — show details" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "$18M — show details" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "$31M — show details" })).not.toBeInTheDocument(); // off-screen
  });

  it("previews a home when its pill is clicked and shares hover with the list", async () => {
    withWebGL();
    const { props } = renderMap();
    const pill = await screen.findByRole("button", { name: "$31M — show details" });
    await userEvent.hover(pill);
    expect(props.onHover).toHaveBeenLastCalledWith("c");
    await userEvent.unhover(pill);
    expect(props.onHover).toHaveBeenLastCalledWith(null);

    await userEvent.click(pill);
    expect(screen.getByRole("link", { name: /\$31M.*5 beds · 6 baths/ })).toHaveAttribute("href", "/listings/home-c");
    await userEvent.click(screen.getByRole("button", { name: "Close preview" }));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("reports the visible area when the user moves the map with “search as I move” on", async () => {
    withWebGL();
    const { props } = renderMap();
    await screen.findByTestId("maplibre");
    map.pan([-119, 33.9, -118.2, 34.3], { user: false }); // our own fitBounds: ignored
    expect(props.onBoundsChange).not.toHaveBeenCalled();
    map.pan([-119, 33.9, -118.2, 34.3]);
    expect(props.onBoundsChange).toHaveBeenCalledWith([-119, 33.9, -118.2, 34.3]);
  });

  it("does not touch the URL when “search as I move” is off", async () => {
    withWebGL();
    const { props } = renderMap({ searchAsMove: false });
    await screen.findByTestId("maplibre");
    map.pan([-119, 33.9, -118.2, 34.3]);
    expect(props.onBoundsChange).not.toHaveBeenCalled();
  });

  it("refits to new results, or to the bbox filter from the URL", async () => {
    withWebGL();
    const { rerender, props } = renderMap();
    await screen.findByTestId("maplibre");
    expect(map.fitBounds).not.toHaveBeenCalled(); // initial view already framed the results

    rerender(<SearchMap {...props} points={POINTS.slice(2)} />);
    expect(map.fitBounds).toHaveBeenLastCalledWith([expect.closeTo(-80.14, 2), expect.closeTo(25.78, 2), expect.closeTo(-74, 2), expect.closeTo(40.73, 2)], { padding: 60, maxZoom: 13, duration: 600 });

    rerender(<SearchMap {...props} points={[]} />);
    expect(map.fitBounds).toHaveBeenLastCalledWith([-124, 24, -70, 49], expect.anything()); // nothing found: whole US

    rerender(<SearchMap {...props} points={[]} bbox={[-118.5, 34, -118.3, 34.12]} />);
    expect(map.fitBounds).toHaveBeenLastCalledWith([-118.5, 34, -118.3, 34.12], { duration: 0 });
  });
});

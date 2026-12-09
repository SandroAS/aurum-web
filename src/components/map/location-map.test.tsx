import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { withoutWebGL, withWebGL } from "@/test/portal";
import LocationMap from "./location-map";
import { MapErrorBoundary } from "./map-error-boundary";

vi.mock("react-map-gl/maplibre", () => import("@/test/portal").then((m) => m.mapLibreModule()));

const where = { lat: 34.03, lng: -118.78 };

describe("<LocationMap />", () => {
  afterEach(() => vi.restoreAllMocks());

  it("pins the exact address", async () => {
    withWebGL();
    render(<LocationMap location={where} label="Carbon Beach House" />);
    expect(await screen.findByLabelText("Carbon Beach House")).toBeInTheDocument();
  });

  it("draws a radius instead of a pin for approximate locations", async () => {
    withWebGL();
    render(<LocationMap location={where} label="Malibu Colony" approximate />);
    expect(await screen.findByLabelText("Approximate location of Malibu Colony")).toBeInTheDocument();
  });

  it("explains when the browser cannot render maps", async () => {
    withoutWebGL();
    render(<LocationMap location={where} label="Carbon Beach House" />);
    expect(await screen.findByText("The interactive map isn't available in this browser.")).toBeInTheDocument();
  });
});

describe("<MapErrorBoundary />", () => {
  it("keeps the page usable when the map crashes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Boom = () => {
      throw new Error("WebGL context lost");
    };
    render(
      <MapErrorBoundary>
        <Boom />
      </MapErrorBoundary>,
    );
    expect(screen.getByText("The map couldn't load. Results are still listed.")).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { LISTINGS } from "@/mocks/seed";
import { AGENT, failWith, renderAs, respondWith } from "@/test/agent-broker";
import { ListingInsights } from "./listing-insights";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("recharts", (orig) => import("@/test/agent-broker").then((m) => m.rechartsMock(orig)));

const listing = { ...LISTINGS.find((l) => l.title === "Stone Canyon Modern")!, price_cents: 52_000_000_00, price_per_sqft_cents: 520_000 };
const insights = (range: [number, number], extra: Record<string, unknown> = {}) => ({
  views_by_day: [
    { date: "2026-11-30", views: 120, saves: 8 },
    { date: "2026-12-01", views: 1_080, saves: 12 },
  ],
  showings: 4,
  offers: 2,
  avg_offer_pct_of_list: 0.946,
  comparables_median_price_per_sqft_cents: 480_000,
  suggested_price_range_cents: range,
  ...extra,
});
const stat = (label: string) => screen.getByText(label).closest("[data-slot='card']")!;

describe("<ListingInsights />", () => {
  it("summarises engagement, offers and comps", async () => {
    renderAs(AGENT, <ListingInsights listing={listing} />, { handlers: [respondWith(`/agent/listings/${listing.id}/insights`, insights([48_000_000_00, 54_000_000_00]))] });
    expect(await screen.findByText("1,200")).toBeInTheDocument();
    expect(stat("Views · 30 days")).toHaveTextContent("20 saves");
    expect(stat("Showings")).toHaveTextContent("4");
    expect(stat("Offers")).toHaveTextContent("2");
    expect(stat("Avg offer / list")).toHaveTextContent("94.6%");
    expect(screen.getByText("Comps median $/sq ft").nextSibling).toHaveTextContent("$4,800");
    expect(screen.getByText("This listing $/sq ft").nextSibling).toHaveTextContent("$5,200");
    expect(screen.getByRole("img", { name: "Suggested $48,000,000 to $54,000,000; list price $52,000,000" })).toBeInTheDocument();
    expect(screen.getByText("Within the suggested range.")).toBeInTheDocument();
  });

  it("flags a list price above the suggested range", async () => {
    renderAs(AGENT, <ListingInsights listing={listing} />, { handlers: [respondWith(`/agent/listings/${listing.id}/insights`, insights([40_000_000_00, 46_000_000_00]))] });
    expect(await screen.findByText("Above the suggested range — consider a price review.")).toBeInTheDocument();
  });

  it("calls out a list price below the range and handles listings without offers", async () => {
    renderAs(AGENT, <ListingInsights listing={listing} />, {
      handlers: [respondWith(`/agent/listings/${listing.id}/insights`, insights([56_000_000_00, 60_000_000_00], { offers: 0, avg_offer_pct_of_list: null }))],
    });
    expect(await screen.findByText("Below the suggested range — expect strong demand.")).toBeInTheDocument();
    expect(stat("Avg offer / list")).toHaveTextContent("—");
  });

  it("works against the live mock API", async () => {
    renderAs(AGENT, <ListingInsights listing={listing} />);
    expect(await screen.findByText("Pricing intelligence")).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: /^Suggested / })).toBeInTheDocument();
  });

  it("shows a retryable error when insights fail", async () => {
    renderAs(AGENT, <ListingInsights listing={listing} />, { handlers: [failWith("get", "/agent/listings/:id/insights", 500, "Analytics warehouse offline")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Analytics warehouse offline");
  });
});

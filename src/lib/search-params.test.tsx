import { describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQueryStates } from "nuqs";
import { renderWithProviders } from "@/test/utils";
import { countActiveFilters, fromListingQuery, searchHref, searchParsers, toListingQuery } from "./search-params";

describe("URL state ↔ API query", () => {
  it("converts dollars in the URL to cents for the API", () => {
    expect(
      toListingQuery({ min_price: 5_000_000, max_price: 20_000_000, beds: 4, type: ["ESTATE", "VILLA"], features: ["Ocean view"], sort: "price_desc", kind: "SALE" }),
    ).toEqual({ min_price: 500_000_000, max_price: 2_000_000_000, min_beds: 4, property_type: ["ESTATE", "VILLA"], features: ["Ocean view"], sort: "price_desc", kind: "SALE" });
  });
  it("serialises the bbox as minLng,minLat,maxLng,maxLat", () => {
    expect(toListingQuery({ bbox: [-118.5, 34, -118.3, 34.12] }).bbox).toBe("-118.50000,34.00000,-118.30000,34.12000");
  });
  it("omits defaults", () => {
    expect(toListingQuery({ sort: "newest", type: [], features: [] })).toEqual({});
  });
  it("round-trips a saved search", () => {
    const q = { neighborhood: "Malibu", min_beds: 4, features: ["Ocean view"], max_price: 3_000_000_000 };
    expect(toListingQuery(fromListingQuery(q))).toEqual({ ...q, kind: "SALE" });
  });
  it("builds shareable /search links", () => {
    expect(searchHref({ neighborhood: "Star Island", beds: 5 })).toBe("/search?beds=5&neighborhood=Star+Island");
  });
  it("counts active filters", () => {
    expect(countActiveFilters({ min_price: 1, type: ["CONDO", "VILLA"], features: [], beds: 3 })).toBe(4);
  });
});

function FiltersProbe() {
  const [s, set] = useQueryStates(searchParsers);
  return (
    <div>
      <p data-testid="state">{JSON.stringify(toListingQuery(s))}</p>
      <button onClick={() => set({ beds: 5, type: ["PENTHOUSE"] })}>apply</button>
    </div>
  );
}

describe("useQueryStates(searchParsers)", () => {
  it("parses the incoming URL", () => {
    renderWithProviders(<FiltersProbe />, { searchParams: "?neighborhood=Tribeca&min_price=10000000&type=PENTHOUSE,CONDO" });
    expect(JSON.parse(screen.getByTestId("state").textContent!)).toEqual({
      kind: "SALE",
      neighborhood: "Tribeca",
      min_price: 1_000_000_000,
      property_type: ["PENTHOUSE", "CONDO"],
    });
  });
  it("writes filter changes back to the URL", async () => {
    const onUrlUpdate = vi.fn();
    renderWithProviders(<FiltersProbe />, { searchParams: "?neighborhood=Tribeca", onUrlUpdate });
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "apply" }));
    });
    const last = onUrlUpdate.mock.calls.at(-1)?.[0] as { queryString: string };
    expect(last.queryString).toContain("beds=5");
    expect(last.queryString).toContain("type=PENTHOUSE");
    expect(last.queryString).toContain("neighborhood=Tribeca");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { map, recordRequests, sessionLoaded, withWebGL } from "@/test/portal";
import { SearchExperience } from "./search-experience";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
vi.mock("react-map-gl/maplibre", () => import("@/test/portal").then((m) => m.mapLibreModule()));
const nav = vi.hoisted(() => ({ push: vi.fn(), params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
  usePathname: () => "/search",
  useSearchParams: () => nav.params,
}));

function setup(searchParams = "") {
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
  const rec = recordRequests();
  const { client } = renderWithProviders(<SearchExperience />, { searchParams, onUrlUpdate });
  /** The latest URL written by the page, as URLSearchParams. */
  const url = () => new URLSearchParams(onUrlUpdate.mock.calls.at(-1)?.[0].queryString ?? "");
  /** The latest /listings API query. */
  const apiQuery = () => rec.reads(/^\/listings$/).at(-1)!.search;
  return { onUrlUpdate, url, apiQuery, rec, client };
}

const resultCount = () => screen.getByRole("heading", { level: 1 }).nextElementSibling!.textContent;
const cards = () => within(screen.getByTestId("search-results")).getAllByTestId("listing-card");

describe("<SearchExperience />", () => {
  let rec: ReturnType<typeof recordRequests> | undefined;
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    map.reset();
    withWebGL();
    proxyAs(null);
  });
  afterEach(() => {
    rec?.stop();
    vi.restoreAllMocks();
  });

  it("searches with the filters in the URL, converting dollars to cents", async () => {
    const s = setup("?neighborhood=Malibu&min_price=20000000&beds=5");
    rec = s.rec;
    expect(await screen.findByRole("heading", { level: 1, name: "Malibu" })).toBeInTheDocument();
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    expect(resultCount()).toMatch(/^\d+ residences?$/);
    expect(Object.fromEntries(s.apiQuery())).toMatchObject({ neighborhood: "Malibu", min_price: "2000000000", min_beds: "5", kind: "SALE" });
    // every result honours the filters
    for (const c of cards()) expect(c).toHaveTextContent(/Malibu/);
  });

  it("writes filter changes to the URL and re-queries", async () => {
    const s = setup();
    rec = s.rec;
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    const before = cards().length;

    await userEvent.click(screen.getByRole("button", { name: /Beds & baths/ }));
    await userEvent.click(within(screen.getByRole("radiogroup", { name: "Bedrooms" })).getByRole("radio", { name: "6+" }));
    await waitFor(() => expect(s.url().get("beds")).toBe("6"));
    await waitFor(() => expect(s.apiQuery().get("min_beds")).toBe("6"));
    await waitFor(() => expect(cards().length).toBeLessThan(before));
    expect(screen.getByRole("button", { name: /6\+ bd/ })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: /^Price/ }));
    await userEvent.click(screen.getByRole("button", { name: "$25M+" }));
    await waitFor(() => expect(s.url().get("min_price")).toBe("25000000"));
    await waitFor(() => expect(s.apiQuery().get("min_price")).toBe("2500000000"));
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: /Home type/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Estate" }));
    await waitFor(() => expect(s.url().get("type")).toBe("ESTATE"));
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: /^More/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Ocean view" }));
    await waitFor(() => expect(s.url().get("features")).toBe("Ocean view"));
    await userEvent.click(within(screen.getByRole("radiogroup", { name: "Minimum square feet" })).getByRole("radio", { name: "8k+" }));
    await waitFor(() => expect(s.url().get("sqft")).toBe("8000"));
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getAllByRole("button", { name: /Clear/ })[0]!);
    await waitFor(() => expect([...s.url().keys()]).toEqual([]));
  });

  it("sorts and switches between buying and leasing", async () => {
    const s = setup("?min_price=1000000");
    rec = s.rec;
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    await userEvent.click(screen.getByRole("combobox", { name: "Sort" }));
    await userEvent.click(await screen.findByRole("option", { name: "Price · high to low" }));
    await waitFor(() => expect(s.url().get("sort")).toBe("price_desc"));

    await userEvent.click(screen.getByRole("radio", { name: "Lease" }));
    await waitFor(() => expect(s.url().get("kind")).toBe("LEASE"));
    expect(s.url().get("min_price")).toBeNull(); // sale prices make no sense for monthly leases
    expect(await screen.findByRole("heading", { level: 1, name: "Luxury leases" })).toBeInTheDocument();
    await waitFor(() => expect(cards().every((c) => c.textContent?.includes("For lease"))).toBe(true));
  });

  it("filters by the visible map area with “search as I move the map”", async () => {
    const s = setup();
    rec = s.rec;
    await screen.findByTestId("maplibre");
    const toggle = screen.getByRole("switch", { name: "Search as I move the map" });
    map.pan([-118.9, 33.9, -118.6, 34.1]);
    expect(s.url().get("bbox")).toBeNull(); // off by default

    await userEvent.click(toggle);
    map.pan([-118.9, 33.9, -118.6, 34.1]);
    await waitFor(() => expect(s.url().get("bbox")).toBe("-118.9,33.9,-118.6,34.1"));
    await waitFor(() => expect(s.apiQuery().get("bbox")).toBe("-118.90000,33.90000,-118.60000,34.10000"));
    expect(await screen.findByText(/in this map area/)).toBeInTheDocument();

    await userEvent.click(toggle);
    await waitFor(() => expect(s.url().get("bbox")).toBeNull());
  });

  it("pins public results on the map (never private exclusives) and highlights the hovered card", async () => {
    const s = setup("?neighborhood=Tribeca");
    rec = s.rec;
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    map.pan([-180, -85, 180, 85], { zoom: 16, user: false });
    const pins = await screen.findAllByRole("button", { name: /— show details$/ });
    // Private exclusives are listed as teasers but never pinned: their location is withheld.
    expect(pins).toHaveLength(cards().filter((c) => c.dataset.teaser === "false").length);
    expect(cards().some((c) => c.dataset.teaser === "true")).toBe(true);
    await userEvent.hover(pins[0]!);
    expect(screen.getByTestId("search-results").querySelector("li.ring-2")).not.toBeNull();
  });

  it("offers to clear filters when nothing matches", async () => {
    const s = setup("?min_price=900000000");
    rec = s.rec;
    expect(await screen.findByText("No residences match — yet")).toBeInTheDocument();
    expect(resultCount()).toBe("0 residences");
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(s.url().get("min_price")).toBeNull());
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
  });

  it("shows teaser cards for private exclusives to anonymous visitors", async () => {
    const s = setup("?q=Private%20Exclusive");
    rec = s.rec;
    await waitFor(() => expect(cards().length).toBeGreaterThan(0));
    const privateCards = cards().filter((c) => c.dataset.visibility === "PRIVATE_EXCLUSIVE");
    expect(privateCards.length).toBeGreaterThan(0);
    for (const c of privateCards) {
      expect(c).toHaveAttribute("data-teaser", "true");
      expect(c).toHaveTextContent("Price upon request");
    }
  });

  describe("Save search", () => {
    it("sends an anonymous visitor to sign in first", async () => {
      nav.params = new URLSearchParams("neighborhood=Malibu");
      const s = setup("?neighborhood=Malibu");
      rec = s.rec;
      await sessionLoaded(s.client);
      await userEvent.click(screen.getByRole("button", { name: "Save search" }));
      expect(nav.push).toHaveBeenCalledWith("/login?next=%2Fsearch%3Fneighborhood%3DMalibu");
    });

    it("saves the current filters (without the map area) for a client", async () => {
      proxyAs("client@aurum.dev");
      const s = setup("?neighborhood=Tribeca&beds=4&type=PENTHOUSE&max_price=30000000&bbox=-74.1,40.6,-73.9,40.8");
      rec = s.rec;
      await waitFor(() => expect(cards().length).toBeGreaterThan(0));
      await sessionLoaded(s.client);
      await userEvent.click(screen.getByRole("button", { name: "Save search" }));
      const dialog = screen.getByRole("dialog", { name: "Save this search" });
      expect(within(dialog).getByLabelText("Name")).toHaveValue("Tribeca · penthouses · 4+ beds · under $30M");
      await userEvent.click(within(dialog).getByRole("combobox", { name: "Alerts" }));
      await userEvent.click(await screen.findByRole("option", { name: "Daily digest" }));
      await userEvent.click(within(dialog).getByRole("button", { name: "Save search" }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Search saved", { description: "We'll alert you daily when new homes match." }));
      const [post] = await s.rec.writes(/^\/me\/saved-searches$/);
      expect(post!.body).toEqual({
        name: "Tribeca · penthouses · 4+ beds · under $30M",
        alert_frequency: "DAILY",
        filters: { kind: "SALE", neighborhood: "Tribeca", min_beds: 4, property_type: ["PENTHOUSE"], max_price: 3_000_000_000 },
      });
    });

    it("tells staff that saved searches are for clients", async () => {
      proxyAs("olivia@aurum.dev");
      const s = setup();
      rec = s.rec;
      await waitFor(() => expect(cards().length).toBeGreaterThan(0));
      await sessionLoaded(s.client);
      await userEvent.click(screen.getByRole("button", { name: "Save search" }));
      expect(toast.info).toHaveBeenCalledWith("Saved searches are available for client accounts");
    });
  });
});

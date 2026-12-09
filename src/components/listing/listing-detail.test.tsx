import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import type { Listing } from "@/lib/api/types";
import { server } from "@/mocks/node";
import { LISTINGS, NOW } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { fetchListing, freezeDate, recordRequests, sessionLoaded, withWebGL } from "@/test/portal";
import { qk } from "@/lib/query-keys";
import { Comparables } from "./comparables";
import { FavoriteButton } from "./favorite-button";
import { InquiryForm } from "./inquiry-form";
import { ListingActions } from "./listing-actions";
import { ListingDetail } from "./listing-detail";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
vi.mock("react-map-gl/maplibre", () => import("@/test/portal").then((m) => m.mapLibreModule()));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }), usePathname: () => "/listings/x" }));

const byTitle = (t: string) => LISTINGS.find((l) => l.title === t)!;
const carbon = byTitle("Carbon Beach House");

describe("<ListingDetail />", () => {
  let listing: Listing;
  beforeEach(async () => {
    freshDb();
    vi.clearAllMocks();
    freezeDate(NOW);
    withWebGL();
    proxyAs("client@aurum.dev");
    listing = await fetchListing(carbon.slug, "client@aurum.dev");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("presents the residence: facts, details, features, map, mortgage, comps and advisor", async () => {
    renderWithProviders(<ListingDetail listing={listing} />);
    expect(screen.getByRole("heading", { level: 1, name: "Carbon Beach House" })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Malibu" })).toHaveAttribute("href", "/search?neighborhood=Malibu");
    expect(screen.getByText("Bedrooms").nextElementSibling).toHaveTextContent("5");
    expect(screen.getByText("Property type").nextElementSibling).toHaveTextContent("Single family");
    expect(screen.getByText("MLS #").nextElementSibling).toHaveTextContent(listing.mls_id!);
    for (const f of listing.features) expect(within(screen.getByRole("region", { name: "Features & amenities" })).getByText(f)).toBeInTheDocument();
    expect(await screen.findByLabelText("Carbon Beach House", { selector: "span" })).toBeInTheDocument(); // map pin
    expect(screen.getByRole("region", { name: "Mortgage calculator" })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Comparable sales" })).toBeInTheDocument();
    const aside = screen.getByRole("complementary", { name: "Pricing and contact" });
    expect(within(aside).getByRole("link", { name: listing.agent.name })).toHaveAttribute("href", `/agents/${listing.agent.slug}`);
    expect(within(aside).getByRole("form", { name: `Contact ${listing.agent.name.split(" ")[0]}` })).toBeInTheDocument();
  });
});

describe("<ListingActions />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("client@aurum.dev");
  });

  it("shows the asking price, estimated payment and buyer actions", async () => {
    renderWithProviders(<ListingActions listing={await fetchListing(carbon.slug)} />);
    expect(screen.getByText("Offered at")).toBeInTheDocument();
    expect(screen.getByText("$34,900,000")).toBeInTheDocument();
    expect(screen.getByText(/^Est\. \$[\d,]+\/mo/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Request a showing|Tour/ })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /Make an offer|Offer/ }).length).toBeGreaterThanOrEqual(2);
  });

  it("shows the sale price and no offer for a sold home", async () => {
    const sold = byTitle("Carbon Beach Modern");
    renderWithProviders(<ListingActions listing={await fetchListing(sold.slug)} />);
    expect(screen.getByText("Sold for")).toBeInTheDocument();
    expect(screen.getByTestId("request-showing")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Make an offer/ })).not.toBeInTheDocument();
  });

  it("prices leases monthly and does not take offers", async () => {
    const lease = byTitle("Summit Drive Lease Estate");
    renderWithProviders(<ListingActions listing={await fetchListing(lease.slug)} />);
    expect(screen.getByText("Monthly lease")).toBeInTheDocument();
    expect(screen.getByText("$125,000")).toBeInTheDocument();
    expect(screen.queryByText(/^Est\./)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Make an offer/ })).not.toBeInTheDocument();
  });

  it("copies the link when native sharing is unavailable", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWithProviders(<ListingActions listing={await fetchListing(carbon.slug)} />);
    await userEvent.click(screen.getByRole("button", { name: "Share this residence" }));
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Link copied"));
  });

  it("uses the native share sheet when available", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    renderWithProviders(<ListingActions listing={await fetchListing(carbon.slug)} />);
    await userEvent.click(screen.getByRole("button", { name: "Share this residence" }));
    expect(share).toHaveBeenCalledWith({ title: "Carbon Beach House", url: window.location.href });
    Reflect.deleteProperty(navigator, "share");
  });
});

describe("<InquiryForm />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
  });

  it("validates, pre-fills the signed-in user and sends the inquiry", async () => {
    proxyAs("client@aurum.dev");
    const rec = recordRequests();
    renderWithProviders(<InquiryForm listingId={carbon.id} listingTitle="Carbon Beach House" agentFirstName="Olivia" />);
    const form = screen.getByRole("form", { name: "Contact Olivia" });
    await waitFor(() => expect(within(form).getByLabelText("Email")).toHaveValue("client@aurum.dev"));
    expect(within(form).getByLabelText("Message")).toHaveValue("I'd like more information about Carbon Beach House.");

    await userEvent.type(within(form).getByLabelText("Phone (optional)"), "abc");
    await userEvent.click(within(form).getByRole("button", { name: "Contact Olivia" }));
    expect(await within(form).findByText("Enter a valid phone number")).toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText("Phone (optional)"));
    await userEvent.type(within(form).getByLabelText("Phone (optional)"), "+1 (310) 555-0100");
    await userEvent.click(within(form).getByRole("button", { name: "Contact Olivia" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Thank you — Olivia will be in touch shortly.");
    expect(toast.success).toHaveBeenCalledWith("Message sent to Olivia", expect.anything());
    const [post] = await rec.writes(/\/inquiries$/);
    expect(post!.body).toEqual({ name: "Test User", email: "client@aurum.dev", phone: "+1 (310) 555-0100", message: "I'd like more information about Carbon Beach House." });
    await userEvent.click(screen.getByRole("button", { name: "Send another" }));
    expect(screen.getByRole("form", { name: "Contact Olivia" })).toBeInTheDocument();
    rec.stop();
  });

  it("requires contact details from anonymous visitors", async () => {
    proxyAs(null);
    renderWithProviders(<InquiryForm listingId={carbon.id} listingTitle="Carbon Beach House" agentFirstName="Olivia" />);
    await userEvent.click(screen.getByRole("button", { name: "Contact Olivia" }));
    expect(await screen.findByText("Please enter your name")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email")).toBeInTheDocument();
  });

  it("reports a failed send", async () => {
    proxyAs("client@aurum.dev");
    server.use(http.post("*/api/proxy/listings/:id/inquiries", () => HttpResponse.json({ error: { code: "rate_limited", message: "Too many messages — try again shortly" } }, { status: 429 })));
    renderWithProviders(<InquiryForm listingId={carbon.id} listingTitle="Carbon Beach House" agentFirstName="Olivia" />);
    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveValue("client@aurum.dev"));
    await userEvent.click(screen.getByRole("button", { name: "Contact Olivia" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many messages — try again shortly"));
  });
});

describe("<Comparables />", () => {
  beforeEach(() => {
    freshDb();
    proxyAs(null);
  });

  it("compares $/sq ft with nearby sales", async () => {
    renderWithProviders(<Comparables listingId={carbon.id} pricePerSqftCents={carbon.price_per_sqft_cents} />);
    const table = await screen.findByRole("table", { name: "Comparable sales" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toHaveTextContent(/km$/);
    expect(screen.getByText(/% vs median$/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Bar chart comparing price per square foot/ })).toBeInTheDocument();
  });

  it("handles no comps and errors", async () => {
    server.use(http.get("*/api/proxy/listings/:id/comparables", () => HttpResponse.json({ data: [], median_price_per_sqft_cents: null })));
    const { unmount } = renderWithProviders(<Comparables listingId={carbon.id} pricePerSqftCents={null} />);
    expect(await screen.findByText("No comparable sales within 5 km in the last 24 months.")).toBeInTheDocument();
    unmount();
    server.resetHandlers();
    proxyAs(null);
    renderWithProviders(<Comparables listingId="missing" pricePerSqftCents={null} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Listing not found");
  });
});

describe("<FavoriteButton />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
  });

  it("saves a home for a client", async () => {
    proxyAs("client@aurum.dev");
    const rec = recordRequests();
    const point = byTitle("Point Dume Bluff");
    const { client } = renderWithProviders(<FavoriteButton listingId={point.id} title="Point Dume Bluff" />);
    await sessionLoaded(client);
    await waitFor(() => expect(client.getQueryState(qk.favorites)?.status).toBe("success"));
    const heart = screen.getByRole("button", { name: "Save Point Dume Bluff to favorites" });
    expect(heart).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(heart);
    expect(heart).toHaveAttribute("aria-pressed", "true"); // optimistic
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved to favorites"));
    expect(heart).toHaveAccessibleName("Remove Point Dume Bluff from favorites");
    expect((await rec.writes()).map((w) => `${w.method} ${w.path}`)).toEqual([`PUT /me/favorites/${point.id}`]);
    rec.stop();
  });

  it("rolls back when saving fails", async () => {
    proxyAs("client@aurum.dev");
    server.use(http.put("*/api/proxy/me/favorites/:id", () => HttpResponse.json({ error: { code: "internal_error", message: "Could not save" } }, { status: 500 })));
    const point = byTitle("Point Dume Bluff");
    const { client } = renderWithProviders(<FavoriteButton listingId={point.id} title="Point Dume Bluff" />);
    await sessionLoaded(client);
    await userEvent.click(screen.getByRole("button", { name: /Point Dume Bluff/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not save"));
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false"));
  });

  it("asks anonymous visitors to sign in and staff to use a client account", async () => {
    proxyAs(null);
    const anon = renderWithProviders(<FavoriteButton listingId={carbon.id} title="Carbon Beach House" />);
    await sessionLoaded(anon.client);
    await userEvent.click(screen.getByRole("button"));
    expect(nav.push).toHaveBeenCalledWith("/login?next=%2F");
    anon.unmount();

    proxyAs("olivia@aurum.dev");
    const staff = renderWithProviders(<FavoriteButton listingId={carbon.id} title="Carbon Beach House" />);
    await sessionLoaded(staff.client);
    await userEvent.click(screen.getByRole("button"));
    expect(toast.info).toHaveBeenCalledWith("Favorites are available for client accounts");
  });
});

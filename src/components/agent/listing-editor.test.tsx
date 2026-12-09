import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LISTINGS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs } from "@/test/agent-broker";
import { ListingEditor } from "./listing-editor";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));
// The real map needs WebGL; a stand-in lets the agent "drop the pin".
vi.mock("./location-map", () => ({
  default: ({ onChange }: { onChange: (lat: number, lng: number) => void }) => (
    <button type="button" onClick={() => onChange(34.0259, -118.7798)}>
      Drop pin on Malibu
    </button>
  ),
}));
vi.mock("recharts", (orig) => import("@/test/agent-broker").then((m) => m.rechartsMock(orig)));

const byTitle = (t: string) => LISTINGS.find((l) => l.title === t)!;
const stoneCanyon = byTitle("Stone Canyon Modern"); // ACTIVE, 8 photos, no open houses
const draft = byTitle("Tower Road Contemporary"); // DRAFT

beforeEach(() => vi.clearAllMocks());

const step = (name: string) => within(screen.getByRole("list", { name: "Listing steps" })).getByRole("button", { name: new RegExp(name) });

async function next(user: ReturnType<typeof userEvent.setup>, label: RegExp | string) {
  await user.click(screen.getByRole("button", { name: label }));
}

describe("<ListingEditor /> — new listing wizard", () => {
  it("validates each step before letting the agent move on", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingEditor />);
    expect(screen.getByRole("heading", { name: "Create a listing" })).toBeInTheDocument();
    expect(step("Details")).toBeDisabled(); // stepper: not reachable yet

    await next(user, /Next: Details/);
    expect(await screen.findByText("Give the listing a title")).toBeInTheDocument();
    expect(screen.getByText("Write a one-line headline")).toBeInTheDocument();
    expect(screen.getByText("Enter a price")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
    expect(step("Basics")).toHaveAttribute("aria-current", "step");
  });

  it("labels the price as monthly rent for lease listings", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingEditor />);
    expect(screen.getByLabelText("List price (USD)")).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Listing type" }));
    await user.click(await screen.findByRole("option", { name: "For lease" }));
    expect(screen.getByLabelText("Monthly rent (USD)")).toBeInTheDocument();
  });

  it("walks basics → details → location → features and creates a draft with the API payload", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingEditor />);

    await user.type(screen.getByLabelText("Title"), "Paradise Cove Retreat");
    await user.type(screen.getByLabelText("Headline"), "Bluff-top glass pavilion above a private cove");
    await user.click(screen.getByRole("combobox", { name: "Visibility" }));
    await user.click(await screen.findByRole("option", { name: "Private exclusive" }));
    await user.type(screen.getByLabelText("List price (USD)"), "27500000");
    await next(user, /Next: Details/);

    expect(await screen.findByLabelText("Bedrooms")).toHaveValue(4);
    await next(user, /Next: Location/);
    expect(await screen.findByText("Enter interior size")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Interior (sq ft)"), "9200");
    await user.type(screen.getByLabelText("HOA / month (USD)"), "1250.5");
    await next(user, /Next: Location/);

    await user.type(await screen.findByLabelText("Street address"), "28128 Pacific Coast Hwy");
    const zip = screen.getByLabelText("ZIP");
    await user.clear(zip);
    await user.type(zip, "902");
    await next(user, /Next: Features/);
    expect(await screen.findByText("5-digit ZIP")).toBeInTheDocument();
    await user.type(zip, "65");
    await user.click(await screen.findByRole("button", { name: "Drop pin on Malibu" }));
    expect(screen.getByLabelText("Latitude")).toHaveValue(34.0259);
    await next(user, /Next: Features/);

    await user.click(await screen.findByRole("button", { name: "Wine cellar" }));
    await user.click(screen.getByRole("button", { name: "Ocean" }));
    expect(screen.getByRole("button", { name: /Wine cellar/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("group", { name: "Features (1)" })).toBeInTheDocument();
    await next(user, /Create draft & add media/);

    expect(await screen.findByText("Draft created — now add media")).toBeInTheDocument();
    const created = requests.find("POST", "/agent/listings");
    expect(created?.body).toMatchObject({
      title: "Paradise Cove Retreat",
      visibility: "PRIVATE_EXCLUSIVE",
      kind: "SALE",
      price_cents: 2_750_000_000,
      interior_sqft: 9200,
      hoa_cents_monthly: 125_050,
      tax_cents_yearly: null,
      lot_sqft: null,
      address: { line1: "28128 Pacific Coast Hwy", zip: "90265", state: "CA", country: "US" },
      location: { lat: 34.0259, lng: -118.7798 },
      features: ["Wine cellar"],
      views: ["Ocean"],
    });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/agent\/listings\/[\w-]+\?step=4$/)));
  });

  it("goes back a step without losing what was typed", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingEditor />);
    expect(screen.getByRole("button", { name: /Back/ })).toBeDisabled();
    await user.type(screen.getByLabelText("Title"), "Villa Aurora");
    await user.type(screen.getByLabelText("Headline"), "Mediterranean calm in the flats");
    await user.type(screen.getByLabelText("List price (USD)"), "12000000");
    await next(user, /Next: Details/);
    await screen.findByLabelText("Bedrooms");
    await user.click(screen.getByRole("button", { name: /Back/ }));
    expect(screen.getByLabelText("Title")).toHaveValue("Villa Aurora");
    // The details step stays reachable from the stepper once visited.
    expect(step("Details")).toBeEnabled();
  });

  it("shows the API error and stays on the step when the draft cannot be created", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingEditor />, { handlers: [failWith("post", "/agent/listings", 422, "Title and price are required", "validation_error")] });
    await user.type(screen.getByLabelText("Title"), "Villa Aurora");
    await user.type(screen.getByLabelText("Headline"), "Mediterranean calm in the flats");
    await user.type(screen.getByLabelText("List price (USD)"), "12000000");
    await next(user, /Next: Details/);
    await user.type(await screen.findByLabelText("Interior (sq ft)"), "6000");
    await next(user, /Next: Location/);
    await user.type(await screen.findByLabelText("Street address"), "1 Aurora Way");
    await next(user, /Next: Features/);
    await next(user, /Create draft & add media/);
    expect(await screen.findByText("Title and price are required")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("<ListingEditor /> — existing listing", () => {
  it("loads the listing and saves only after something changed", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} />);
    expect(await screen.findByRole("heading", { name: "Stone Canyon Modern" })).toBeInTheDocument();
    expect(screen.getByText(/\$52,000,000/)).toBeInTheDocument();
    const save = screen.getByRole("button", { name: /Save changes/ });
    expect(save).toBeDisabled();

    const price = screen.getByLabelText("List price (USD)");
    expect(price).toHaveValue(52_000_000);
    await user.clear(price);
    await user.type(price, "49500000");
    expect(save).toBeEnabled();
    await user.click(save);

    expect(await screen.findByText("Changes saved")).toBeInTheDocument();
    expect(requests.find("PATCH", `/agent/listings/${stoneCanyon.id}`)?.body).toMatchObject({ price_cents: 4_950_000_000, title: "Stone Canyon Modern" });
    await waitFor(() => expect(screen.getByRole("button", { name: /Save changes/ })).toBeDisabled());
  });

  it("refuses to save invalid edits", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} />);
    const title = await screen.findByLabelText("Title");
    await user.clear(title);
    await user.type(title, "ab");
    await user.click(screen.getByRole("button", { name: /Save changes/ }));
    expect(await screen.findByText("Some fields need attention")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);
  });

  it("jumps back to the first invalid step when finishing the form", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} initialStep={3} />);
    await screen.findByRole("heading", { name: "Stone Canyon Modern" });
    await user.click(step("Basics"));
    const headline = screen.getByLabelText("Headline");
    await user.clear(headline);
    await user.click(step("Features"));
    await next(user, /Next: Media/);
    expect(await screen.findByText("Write a one-line headline")).toBeInTheDocument();
    expect(step("Basics")).toHaveAttribute("aria-current", "step");
  });

  it("saves pending changes when advancing from features to media", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} initialStep={3} />);
    await user.click(await screen.findByRole("button", { name: "Golf simulator" }));
    await next(user, /Next: Media/);
    expect(await screen.findByText("Changes saved")).toBeInTheDocument();
    expect((requests.find("PATCH", `/agent/listings/${stoneCanyon.id}`)?.body as { amenities: string[] }).amenities).toContain("Golf simulator");
    expect(await screen.findByLabelText("URL")).toBeInTheDocument();
  });

  it("shows insights when opened on that tab", async () => {
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} initialTab="insights" />);
    expect(await screen.findByText("Views · 30 days")).toBeInTheDocument();
    expect(screen.getByText("Pricing intelligence")).toBeInTheDocument();
  });

  it("shows a retryable error when the listing cannot be loaded", async () => {
    renderAs(AGENT, <ListingEditor listingId="does-not-exist" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Listing not found");
  });
});

describe("<ListingEditor /> — publish step (listing state machine)", () => {
  it("offers only the legal transitions and applies one", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} initialStep={5} />);
    const status = (await screen.findByText("Status")).closest("[data-slot='card']") as HTMLElement;
    expect(within(status).getAllByRole("button").map((b) => b.textContent)).toEqual(["Mark under contract", "Take off market"]);

    await user.click(within(status).getByRole("button", { name: "Take off market" }));
    expect(await screen.findByText("Listing is now off market")).toBeInTheDocument();
    expect(requests.find("POST", `/agent/listings/${stoneCanyon.id}/status`)?.body).toEqual({ status: "OFF_MARKET" });
    await waitFor(() => expect(within(status).getAllByRole("button").map((b) => b.textContent)).toEqual(["Publish as active", "Move to draft"]));
    expect(within(status).getByRole("link", { name: /Preview public page/ })).toHaveAttribute("href", `/listings/${stoneCanyon.slug}`);
  });

  it("explains why a draft without photos cannot go live", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingEditor listingId={draft.id} initialStep={5} />, {
      handlers: [failWith("post", "/agent/listings/:id/status", 422, "Add at least one photo before publishing", "validation_error")],
    });
    await user.click(await screen.findByRole("button", { name: "Publish as active" }));
    expect(await screen.findByText("Add at least one photo before publishing")).toBeInTheDocument();
  });

  it("tells the agent a sold listing is final", async () => {
    renderAs(AGENT, <ListingEditor listingId={byTitle("Tower Road Modern").id} initialStep={5} />);
    expect(await screen.findByText("This listing is closed — no further transitions.")).toBeInTheDocument();
  });

  it("schedules a private open house and rejects an end before the start", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingEditor listingId={stoneCanyon.id} initialStep={5} />);
    expect(await screen.findByText("No open houses scheduled.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Starts"), "2026-12-12T14:00");
    await user.type(screen.getByLabelText("Ends"), "2026-12-12T13:00");
    await user.click(screen.getByRole("button", { name: /Schedule/ }));
    expect(await screen.findByText("End time must be after the start")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);

    await user.clear(screen.getByLabelText("Ends"));
    await user.type(screen.getByLabelText("Ends"), "2026-12-12T16:00");
    await user.click(screen.getByRole("switch", { name: "Private preview" }));
    await user.click(screen.getByRole("button", { name: /Schedule/ }));
    expect(await screen.findByText("Open house scheduled")).toBeInTheDocument();
    expect(requests.find("POST", `/agent/listings/${stoneCanyon.id}/open-houses`)?.body).toEqual({
      starts_at: new Date("2026-12-12T14:00").toISOString(),
      ends_at: new Date("2026-12-12T16:00").toISOString(),
      private: true,
    });
    expect(await screen.findByText("Private preview", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByLabelText("Starts")).toHaveValue("");
  });
});

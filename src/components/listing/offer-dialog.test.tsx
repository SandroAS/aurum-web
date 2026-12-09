import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Listing } from "@/lib/api/types";
import { server } from "@/mocks/node";
import { LISTINGS, NOW } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { fetchListing, freezeDate, recordRequests, sessionLoaded } from "@/test/portal";
import { OfferDialog } from "./offer-dialog";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }), usePathname: () => "/listings/carbon-beach-house" }));

const slug = LISTINGS.find((l) => l.title === "Carbon Beach House")!.slug; // listed at $34.9M

async function openOffer(listing: Listing) {
  const { client } = renderWithProviders(<OfferDialog listing={listing} trigger={(open) => <Button onClick={open}>Make an offer</Button>} />);
  await sessionLoaded(client); // the client-only gate needs to know who's asking
  await userEvent.click(screen.getByRole("button", { name: "Make an offer" }));
  return screen.getByRole("dialog", { name: "Make an offer" });
}
const step = () => screen.getByRole("list", { name: "Offer steps" }).querySelector("[aria-current=step]")?.textContent;
const continueTo = async (dialog: HTMLElement, label: string) => {
  await userEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(step()).toContain(label));
};

describe("<OfferDialog />", () => {
  let listing: Listing;
  beforeEach(async () => {
    freshDb();
    vi.clearAllMocks();
    freezeDate(NOW);
    proxyAs("client@aurum.dev");
    listing = await fetchListing(slug, "client@aurum.dev");
  });
  afterEach(() => vi.useRealTimers());

  it("walks price → financing → terms → review and submits once with an Idempotency-Key", async () => {
    const rec = recordRequests();
    const dialog = await openOffer(listing);
    expect(dialog).toHaveTextContent("Carbon Beach House · listed at $34,900,000");
    expect(within(dialog).getByLabelText("Offer price (USD)")).toHaveValue(34_900_000);

    const amount = within(dialog).getByLabelText("Offer price (USD)");
    await userEvent.clear(amount);
    await userEvent.type(amount, "33500000");
    const earnest = within(dialog).getByLabelText("Earnest money (USD)");
    await userEvent.clear(earnest);
    await userEvent.type(earnest, "1005000");
    await continueTo(dialog, "Financing");
    await userEvent.click(within(dialog).getByLabelText(/All cash/));
    await continueTo(dialog, "Terms");
    await userEvent.type(within(dialog).getByLabelText("Note to the other party"), "Flexible on closing.");
    await continueTo(dialog, "Review");

    expect(dialog).toHaveTextContent("$33,500,000");
    expect(dialog).toHaveTextContent("All cash");
    expect(dialog).toHaveTextContent("“Flexible on closing.”");
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit offer" }));

    expect(await within(dialog).findByText("Your offer is in")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "View my offers" })).toHaveAttribute("href", "/account/offers");
    expect(toast.success).toHaveBeenCalledWith("Offer submitted", { description: `${listing.agent.name} has been notified.` });
    const [post] = await rec.writes(/\/offers$/);
    expect(post!.path).toBe(`/listings/${listing.id}/offers`);
    expect(post!.headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/);
    expect(post!.body).toEqual({
      amount_cents: 3_350_000_000,
      earnest_money_cents: 100_500_000,
      financing: "CASH",
      down_payment_pct: 100,
      contingencies: ["INSPECTION", "APPRAISAL"],
      closing_date: "2027-01-16",
      message: "Flexible on closing.",
    });
    rec.stop();
  });

  it("blocks a step until its fields are valid", async () => {
    const dialog = await openOffer(listing);
    const earnest = within(dialog).getByLabelText("Earnest money (USD)");
    await userEvent.clear(earnest);
    await userEvent.type(earnest, "1000");
    await userEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(await within(dialog).findByText("Earnest money is usually at least 1% of the offer")).toBeInTheDocument();
    expect(step()).toContain("Price");

    const amount = within(dialog).getByLabelText("Offer price (USD)");
    await userEvent.clear(amount);
    await userEvent.type(amount, "349000000{Enter}"); // Enter advances like Continue
    expect(await within(dialog).findByText("That's more than double the list price — check the zeros")).toBeInTheDocument();
    expect(step()).toContain("Price");
  });

  it("reuses the same Idempotency-Key when a failed submission is retried", async () => {
    let calls = 0;
    server.use(
      http.post("*/api/proxy/listings/:id/offers", () => {
        calls += 1;
        return calls === 1 ? HttpResponse.json({ error: { code: "internal_error", message: "Gateway timeout" } }, { status: 504 }) : undefined;
      }),
    );
    const rec = recordRequests();
    const dialog = await openOffer(listing);
    await continueTo(dialog, "Financing");
    await continueTo(dialog, "Terms");
    await continueTo(dialog, "Review");
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit offer" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Gateway timeout"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit offer" }));
    expect(await within(dialog).findByText("Your offer is in")).toBeInTheDocument();

    const keys = (await rec.writes(/\/offers$/)).map((r) => r.headers.get("idempotency-key"));
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    rec.stop();
  });

  it("lets the buyer go back a step", async () => {
    const dialog = await openOffer(listing);
    await continueTo(dialog, "Financing");
    await userEvent.click(within(dialog).getByRole("button", { name: "Back" }));
    expect(step()).toContain("Price");
  });

  it("sends anonymous visitors to sign in", async () => {
    proxyAs(null);
    const { client } = renderWithProviders(<OfferDialog listing={listing} trigger={(open) => <Button onClick={open}>Make an offer</Button>} />);
    await sessionLoaded(client);
    await userEvent.click(screen.getByRole("button", { name: "Make an offer" }));
    expect(nav.push).toHaveBeenCalledWith("/login?next=%2Flistings%2Fcarbon-beach-house");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tells staff to use a client account", async () => {
    proxyAs("olivia@aurum.dev");
    const { client } = renderWithProviders(<OfferDialog listing={listing} trigger={(open) => <Button onClick={open}>Make an offer</Button>} />);
    await sessionLoaded(client);
    await userEvent.click(screen.getByRole("button", { name: "Make an offer" }));
    expect(toast.info).toHaveBeenCalledWith("Sign in with a client account to make an offer", { description: "Try the demo buyer: client@aurum.dev" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { db } from "@/mocks/db";
import { CLIENT, NOW, OFFERS, summary } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { freezeDate, recordRequests } from "@/test/portal";
import { OffersView } from "./offers-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: nav.push, refresh: vi.fn() }),
  usePathname: () => "/account/offers",
  useSearchParams: () => nav.params,
}));

const offer = OFFERS[0]!; // Franklin Street Penthouse: buyer v1 → agent v2 → buyer v3 (awaiting the sellers)

/** Rewind the negotiation to the sellers' counter (v2) so it is the buyer's move. */
function sellersCountered() {
  const o = db().offers.find((x) => x.id === offer.id)!;
  o.history.pop();
  o.current = o.history.at(-1)!.terms;
}

describe("<OffersView />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    nav.params = new URLSearchParams();
    freezeDate(NOW);
    proxyAs("client@aurum.dev");
  });
  afterEach(() => vi.useRealTimers());

  it("shows the open offer's current terms while waiting on the sellers", async () => {
    renderWithProviders(<OffersView />);
    expect(await screen.findByText("Current terms · v3")).toBeInTheDocument();
    expect(screen.getAllByText("$23,400,000").length).toBeGreaterThan(0);
    expect(screen.getByText(/Your terms are with the sellers/)).toBeInTheDocument();
    expect(screen.getByText(/^Expires in 2d \d+h$/)).toBeInTheDocument();
    // Nobody accepts their own terms: no Accept / Counter on the buyer's own version.
    expect(screen.queryByRole("button", { name: /Accept terms/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Counter" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Negotiation history" })).getAllByRole("listitem")).toHaveLength(3);
  });

  it("withdraws an offer after confirmation", async () => {
    const rec = recordRequests();
    renderWithProviders(<OffersView />);
    await userEvent.click(await screen.findByRole("button", { name: /Withdraw/ }));
    const dialog = await screen.findByRole("dialog", { name: "Withdraw this offer?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Withdraw offer" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Offer withdrawn"));
    expect((await rec.writes()).map((r) => `${r.method} ${r.path}`)).toEqual([`POST /offers/${offer.id}/withdraw`]);
    expect(await screen.findAllByText("Withdrawn")).not.toHaveLength(0);
    rec.stop();
  });

  it("accepts the sellers' counter and links to the new escrow tracker", async () => {
    sellersCountered();
    renderWithProviders(<OffersView />);
    expect(await screen.findByText(/countered on behalf of the sellers/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Accept terms/ }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const [message, opts] = vi.mocked(toast.success).mock.calls[0]!;
    expect(message).toBe("Offer accepted — you're under contract!");
    const deal = db().deals.find((d) => d.offer_id === offer.id)!;
    expect(deal.price_cents).toBe(24_100_000_00);
    (opts as unknown as { action: { onClick: () => void } }).action.onClick();
    expect(nav.push).toHaveBeenCalledWith(`/account/deals/${deal.id}`);
    expect(await screen.findByRole("link", { name: "Open escrow tracker" })).toHaveAttribute("href", `/account/deals/${deal.id}`);
  });

  it("sends a counter-offer with the edited terms", async () => {
    sellersCountered();
    const rec = recordRequests();
    renderWithProviders(<OffersView />);
    await userEvent.click(await screen.findByRole("button", { name: "Counter" }));
    const dialog = await screen.findByRole("dialog", { name: "Counter-offer" });
    const amount = within(dialog).getByLabelText("Offer price (USD)");
    await userEvent.clear(amount);
    await userEvent.type(amount, "23800000");
    await userEvent.click(within(dialog).getByRole("button", { name: "Send counter" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Counter-offer sent"));
    const [req] = await rec.writes(/\/counter$/);
    expect(req!.path).toBe(`/offers/${offer.id}/counter`);
    expect(req!.body).toMatchObject({ terms: { amount_cents: 23_800_000_00, financing: "MORTGAGE" } });
    expect(await screen.findByText("Current terms · v3")).toBeInTheDocument();
    rec.stop();
  });

  it("surfaces API errors from offer actions", async () => {
    sellersCountered();
    renderWithProviders(<OffersView />);
    await screen.findByRole("button", { name: /Accept terms/ });
    db().offers.find((x) => x.id === offer.id)!.status = "WITHDRAWN"; // changed elsewhere meanwhile
    await userEvent.click(screen.getByRole("button", { name: /Accept terms/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Offer is WITHDRAWN"));
  });

  it("lists open offers first and selects one via the URL", async () => {
    const other = structuredClone(OFFERS[1]!);
    db().offers.push({ ...other, buyer: summary(CLIENT), status: "REJECTED" });
    nav.params = new URLSearchParams({ offer: other.id });
    renderWithProviders(<OffersView />);
    const items = within(await screen.findByRole("navigation", { name: "Your offers" })).getAllByRole("button");
    expect(items.map((b) => b.textContent)).toEqual([expect.stringContaining("Franklin Street Penthouse"), expect.stringContaining("The Roxbury Residence")]);
    expect(items[1]).toHaveAttribute("aria-current", "true");
    await userEvent.click(items[0]!);
    expect(nav.replace).toHaveBeenCalledWith(`/account/offers?offer=${offer.id}`, { scroll: false });
  });

  it("invites the user to browse when there are no offers", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<OffersView />);
    expect(await screen.findByText("No offers yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse homes" })).toHaveAttribute("href", "/search");
  });
});

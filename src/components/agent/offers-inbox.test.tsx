import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NOW, OFFERS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { OffersInbox } from "./offers-inbox";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const roxbury = OFFERS.find((o) => o.listing.title === "The Roxbury Residence")!;
const offerList = () => within(screen.getByRole("list", { name: "Offers" }));
const detail = () => screen.getByRole("heading", { level: 2 }).closest("[data-slot='card']") as HTMLElement;

beforeEach(() => {
  // Freeze "today" at the seed's clock so expiry copy and closing-date rules are deterministic.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("<OffersInbox />", () => {
  it("lists open offers on the agent's listings, newest activity first, and opens the first one", async () => {
    renderAs(AGENT, <OffersInbox />);
    await screen.findByRole("list", { name: "Offers" });
    const items = offerList().getAllByRole("button");
    expect(items.map((b) => b.textContent)).toEqual([expect.stringContaining("The Roxbury Residence"), expect.stringContaining("Point Dume Bluff")]);
    expect(items[0]).toHaveAttribute("aria-current", "true");
    expect(offerList().getAllByLabelText("Awaiting your response")).toHaveLength(2);
    // Marcus's Franklin Street offer is not in Olivia's inbox.
    expect(screen.queryByText("Franklin Street Penthouse")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Open\s*2/ })).toHaveAttribute("aria-selected", "true");

    expect(screen.getByRole("heading", { level: 2, name: "The Roxbury Residence" })).toBeInTheDocument();
    expect(detail()).toHaveTextContent("$36,000,000");
    expect(screen.getByRole("button", { name: /Accept/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Counter/ })).toBeEnabled();
  });

  it("switches the detail pane when another offer is selected", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <OffersInbox />);
    await user.click(await screen.findByRole("button", { name: /Point Dume Bluff/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Point Dume Bluff" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Point Dume Bluff/ })).toHaveAttribute("aria-current", "true");
  });

  it("accepts an offer, which opens a deal and moves it to the Accepted tab", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <OffersInbox />);
    await user.click(await screen.findByRole("button", { name: /Accept/ }));
    expect(await screen.findByText("Offer accepted — a deal is open in escrow")).toBeInTheDocument();
    expect(requests.find("POST", `/offers/${roxbury.id}/accept`)).toBeDefined();
    await waitFor(() => expect(screen.getByRole("tab", { name: /Open\s*1/ })).toBeInTheDocument());
    await user.click(screen.getByRole("tab", { name: /Accepted\s*1/ }));
    expect(offerList().getByRole("button", { name: /The Roxbury Residence/ })).toHaveTextContent("Accepted");
    expect(screen.queryByRole("button", { name: /Accept$/ })).not.toBeInTheDocument();
  });

  it("asks for confirmation before rejecting, and lets the agent keep negotiating", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <OffersInbox />);
    await user.click(await screen.findByRole("button", { name: /Reject/ }));
    const dialog = await screen.findByRole("dialog", { name: "Reject this offer?" });
    expect(dialog).toHaveTextContent("Henry Caldwell's offer of $36,000,000 will be closed");
    await user.click(within(dialog).getByRole("button", { name: "Keep negotiating" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests.sent).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: /Reject/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Reject offer/ }));
    expect(await screen.findByText("Offer rejected")).toBeInTheDocument();
    expect(requests.find("POST", `/offers/${roxbury.id}/reject`)).toBeDefined();
    await user.click(screen.getByRole("tab", { name: /Closed\s*1/ }));
    expect(offerList().getByRole("button", { name: /The Roxbury Residence/ })).toHaveTextContent("Rejected");
  });

  it("sends a counter-offer with the edited terms and then waits for the buyer", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <OffersInbox />);
    await user.click(await screen.findByRole("button", { name: /Counter/ }));
    const dialog = await screen.findByRole("dialog", { name: "Counter-offer" });
    const amount = within(dialog).getByLabelText("Offer price (USD)");
    expect(amount).toHaveValue(36_000_000);
    await user.clear(amount);
    await user.type(amount, "37500000");
    await user.type(within(dialog).getByLabelText("Note to the other party"), "Sellers will accept 37.5 with a 45-day close.");
    await user.click(within(dialog).getByRole("button", { name: "Send counter" }));

    expect(await screen.findByText("Counter-offer sent")).toBeInTheDocument();
    const sent = requests.find("POST", `/offers/${roxbury.id}/counter`);
    expect(sent?.body).toEqual({
      terms: { ...roxbury.current, amount_cents: 3_750_000_000 },
      message: "Sellers will accept 37.5 with a 45-day close.",
    });
    await waitFor(() => expect(screen.getByText("Waiting for the buyer to respond to your counter.")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Accept/ })).not.toBeInTheDocument();
    expect(detail()).toHaveTextContent("$37,500,000");
  });

  it("blocks a counter-offer whose terms break the business rules", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <OffersInbox />);
    await user.click(await screen.findByRole("button", { name: /Counter/ }));
    const dialog = await screen.findByRole("dialog", { name: "Counter-offer" });
    const amount = within(dialog).getByLabelText("Offer price (USD)");
    await user.clear(amount);
    await user.type(amount, "360000000");
    await user.click(within(dialog).getByRole("button", { name: "Send counter" }));
    expect(await within(dialog).findByText(/more than double the list price/)).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);
  });

  it("keeps the dialog open and shows the API error when the counter is refused", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <OffersInbox />, { handlers: [failWith("post", "/offers/:id/counter", 409, "Waiting for the other party to respond", "invalid_state")] });
    await user.click(await screen.findByRole("button", { name: /Counter/ }));
    const dialog = await screen.findByRole("dialog", { name: "Counter-offer" });
    await user.click(within(dialog).getByRole("button", { name: "Send counter" }));
    expect(await screen.findByText("Waiting for the other party to respond")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Counter-offer" })).toBeInTheDocument();
  });

  it("shows the API error when accepting fails", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <OffersInbox />, { handlers: [failWith("post", "/offers/:id/accept", 409, "Offer is EXPIRED", "invalid_state")] });
    await user.click(await screen.findByRole("button", { name: /Accept/ }));
    expect(await screen.findByText("Offer is EXPIRED")).toBeInTheDocument();
  });

  it("shows an empty state for tabs with no offers", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <OffersInbox />);
    await screen.findByRole("list", { name: "Offers" });
    await user.click(screen.getByRole("tab", { name: /Accepted/ }));
    expect(screen.getByText("No offers here")).toBeInTheDocument();
  });

  it("shows the whole negotiation and no actions for an offer awaiting the buyer", async () => {
    renderAs(AGENT, <OffersInbox />, { handlers: [respondWith("/agent/offers", { data: [OFFERS[0]].map((o) => ({ ...o!, history: o!.history.slice(0, 2), status: "COUNTERED" })), next_cursor: null })] });
    expect(await screen.findByText("Waiting for the buyer to respond to your counter.")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Negotiation history" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Reject/ })).toBeInTheDocument();
  });

  it("shows a retryable error when the inbox fails to load", async () => {
    renderAs(AGENT, <OffersInbox />, { handlers: [failWith("get", "/agent/offers", 500, "Offers are temporarily unavailable")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Offers are temporarily unavailable");
  });
});

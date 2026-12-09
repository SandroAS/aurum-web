import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEALS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { DealsBoard } from "./deals-board";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const MARCUS = "marcus@aurum.dev";
const broadBeach = DEALS.find((d) => d.listing.title === "Broad Beach Pavilion")!;
const harrison = DEALS.find((d) => d.listing.title === "Harrison Street Loft")!;

const stat = (label: string) => screen.getByText(label, { selector: "p" }).closest("[data-slot='card']")!;
const milestone = (label: string) => within(screen.getByRole("list", { name: "Escrow milestones" })).getByText(label).closest("li")!;

async function pick(user: ReturnType<typeof userEvent.setup>, milestoneLabel: string, action: string) {
  await user.click(screen.getByRole("button", { name: `Update ${milestoneLabel}` }));
  await user.click(await screen.findByRole("menuitem", { name: action }));
}

describe("<DealsBoard />", () => {
  it("summarises the agent's deals in escrow with milestones, commission split and documents", async () => {
    renderAs(AGENT, <DealsBoard />);
    expect(await screen.findByRole("heading", { name: "Broad Beach Pavilion" })).toBeInTheDocument();
    expect(screen.queryByText("Harrison Street Loft")).not.toBeInTheDocument();

    expect(stat("In escrow")).toHaveTextContent("1");
    expect(stat("Volume under contract")).toHaveTextContent("$20.4M");
    expect(stat("Pending commission")).toHaveTextContent("$510K");

    expect(screen.getByText("Buyer Charlotte Hayes", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("$20,400,000")).toBeInTheDocument();
    expect(screen.getByText("2.5% of price")).toBeInTheDocument();
    expect(screen.getByText("Agent · Olivia Laurent").nextSibling).toHaveTextContent("$357,000");
    expect(screen.getByText("Brokerage").nextSibling).toHaveTextContent("$153,000");
    expect(screen.getByText("· 2/4 signed")).toBeInTheDocument();
    expect(milestone("Inspection")).toHaveTextContent(/Done/);
    expect(milestone("Financing")).toHaveTextContent("Waived");
    expect(milestone("Earnest money")).toHaveAttribute("aria-current", "step");
    // Not clear to close yet.
    expect(screen.queryByRole("button", { name: /Close deal/ })).not.toBeInTheDocument();
  });

  it("marks a milestone done through the update menu", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <DealsBoard />);
    await screen.findByRole("heading", { name: "Broad Beach Pavilion" });
    await pick(user, "Appraisal", "Mark done");
    expect(await screen.findByText("Appraisal completed")).toBeInTheDocument();
    expect(requests.find("POST", `/deals/${broadBeach.id}/milestones/APPRAISAL`)?.body).toEqual({ status: "DONE" });
    await waitFor(() => expect(milestone("Appraisal")).toHaveTextContent(/Done/));
  });

  it("only offers the transitions that make sense for each milestone", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <DealsBoard />);
    await screen.findByRole("heading", { name: "Broad Beach Pavilion" });
    await user.click(screen.getByRole("button", { name: "Update Closing" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Mark done"]); // closing can't be waived
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    await pick(user, "Financing", "Reopen");
    expect(await screen.findByText("Financing reopened")).toBeInTheDocument();
    await pick(user, "Inspection", "Waive");
    expect(await screen.findByText("Inspection waived")).toBeInTheDocument();
  });

  it("reports a failed milestone update", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <DealsBoard />, { handlers: [failWith("post", "/deals/:id/milestones/:key", 403, "You do not have access to this resource", "forbidden")] });
    await screen.findByRole("heading", { name: "Broad Beach Pavilion" });
    await pick(user, "Title", "Mark done");
    expect(await screen.findByText("You do not have access to this resource")).toBeInTheDocument();
  });

  it("adds a document for the buyer to sign, validating the name first", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <DealsBoard />);
    await screen.findByRole("heading", { name: "Broad Beach Pavilion" });
    await user.click(screen.getByRole("button", { name: /Add document/ }));
    const dialog = await screen.findByRole("dialog", { name: "Add a document" });
    await user.type(within(dialog).getByLabelText("Name"), "NH");
    await user.click(within(dialog).getByRole("button", { name: /Add document/ }));
    expect(await screen.findByText("Give the document a name")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);

    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Natural Hazard Disclosure");
    await user.click(within(dialog).getByRole("combobox", { name: "Kind" }));
    await user.click(await screen.findByRole("option", { name: "addendum" }));
    await user.click(within(dialog).getByRole("button", { name: /Add document/ }));

    expect(await screen.findByText("Document added — the buyer can now review and sign it")).toBeInTheDocument();
    expect(requests.find("POST", `/deals/${broadBeach.id}/documents`)?.body).toEqual({ name: "Natural Hazard Disclosure", kind: "ADDENDUM", url: "#" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Natural Hazard Disclosure")).toBeInTheDocument();
    expect(screen.getByText("· 2/5 signed")).toBeInTheDocument();
  });

  it("closes a clear-to-close deal at the final price and previews the commission split", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(MARCUS, <DealsBoard />);
    await screen.findByRole("heading", { name: "Harrison Street Loft" });
    await user.click(screen.getByRole("button", { name: /Close deal/ }));
    const dialog = await screen.findByRole("dialog", { name: "Close Harrison Street Loft" });
    const price = within(dialog).getByLabelText("Final sale price (USD)");
    expect(price).toHaveValue(8_700_000);
    expect(within(dialog).getByText("Gross commission (3%)").nextSibling).toHaveTextContent("$261,000");

    await user.clear(price);
    await user.type(price, "8500000");
    expect(within(dialog).getByText("Gross commission (3%)").nextSibling).toHaveTextContent("$255,000");
    expect(within(dialog).getByText("Agent · Marcus Reed").nextSibling).toHaveTextContent("$165,750");
    expect(within(dialog).getByText("Brokerage").nextSibling).toHaveTextContent("$89,250");

    await user.click(within(dialog).getByRole("button", { name: /Confirm closing/ }));
    expect(await screen.findByText("Deal closed · commission posted to the ledger")).toBeInTheDocument();
    expect(requests.find("POST", `/deals/${harrison.id}/close`)?.body).toEqual({ final_price_cents: 850_000_000 });
    await waitFor(() => expect(screen.queryByRole("button", { name: /Close deal/ })).not.toBeInTheDocument());
    expect(screen.getByText("Closed")).toBeInTheDocument();
    expect(screen.getByText("$8,500,000")).toBeInTheDocument();
    // A closed deal is read-only.
    expect(screen.queryByRole("button", { name: /^Update / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add document/ })).not.toBeInTheDocument();
    expect(stat("In escrow")).toHaveTextContent("0");
  });

  it("disables closing without a price and surfaces a refused close", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(MARCUS, <DealsBoard />, { handlers: [failWith("post", "/deals/:id/close", 409, "Deal already closed", "invalid_state")] });
    await user.click(await screen.findByRole("button", { name: /Close deal/ }));
    const dialog = await screen.findByRole("dialog");
    await user.clear(within(dialog).getByLabelText("Final sale price (USD)"));
    expect(within(dialog).getByRole("button", { name: /Confirm closing/ })).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Final sale price (USD)"), "8700000");
    await user.click(within(dialog).getByRole("button", { name: /Confirm closing/ }));
    expect(await screen.findByText("Deal already closed")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows an empty state before any offer is accepted", async () => {
    renderAs(AGENT, <DealsBoard />, { handlers: [respondWith("/agent/deals", { data: [], next_cursor: null })] });
    expect(await screen.findByText("No deals yet")).toBeInTheDocument();
  });

  it("shows a retryable error when deals fail to load", async () => {
    renderAs(AGENT, <DealsBoard />, { handlers: [failWith("get", "/agent/deals", 500, "Deals are unavailable")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Deals are unavailable");
  });
});

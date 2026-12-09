import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LISTINGS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs } from "@/test/agent-broker";
import { ListingsTable } from "./listings-table";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const rowOf = (title: string) => screen.getByText(title).closest("tr")!;
const titles = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("link")[0]!.querySelector("p")!.textContent);
const stoneCanyon = LISTINGS.find((l) => l.title === "Stone Canyon Modern")!;

describe("<ListingsTable />", () => {
  it("shows the agent's inventory with status counts, prices and links", async () => {
    renderAs(AGENT, <ListingsTable />);
    await screen.findByText("Stone Canyon Modern");
    expect(screen.getByRole("tab", { name: /All\s*17/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Active\s*9/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Sold\s*6/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Draft\s*1/ })).toBeInTheDocument();

    const row = rowOf("Stone Canyon Modern");
    expect(row).toHaveTextContent("$52,000,000");
    expect(within(row).getAllByRole("link")[0]).toHaveAttribute("href", `/agent/listings/${stoneCanyon.id}`);
    expect(rowOf("Summit Drive Lease Estate")).toHaveTextContent(/Lease.*\/mo/);
    expect(rowOf("Private Exclusive · Malibu Colony")).toHaveTextContent("· Private");
    expect(screen.queryByText("Franklin Street Penthouse")).not.toBeInTheDocument(); // Marcus's
  });

  it("filters by status tab and by search text", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingsTable />);
    await screen.findByText("Stone Canyon Modern");
    await user.click(screen.getByRole("tab", { name: /Draft/ }));
    expect(titles()).toEqual(["Tower Road Contemporary"]);
    await user.click(screen.getByRole("tab", { name: /All/ }));
    await user.type(screen.getByLabelText("Search listings"), "carbon beach");
    expect(titles()).toEqual(["Carbon Beach House", "Carbon Beach Modern"]);
    await user.click(screen.getByRole("tab", { name: /Under contract/ }));
    expect(screen.getByText("No listings here")).toBeInTheDocument();
  });

  it("changes a listing's status from the row menu using only legal transitions", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ListingsTable />);
    await user.click(await screen.findByRole("button", { name: "Actions for Stone Canyon Modern" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: /Insights/ })).toHaveAttribute("href", `/agent/listings/${stoneCanyon.id}?tab=insights`);
    expect(within(menu).queryByRole("menuitem", { name: "Publish as active" })).not.toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Mark under contract" }));

    expect(await screen.findByText("Stone Canyon Modern is now under contract")).toBeInTheDocument();
    expect(requests.find("POST", `/agent/listings/${stoneCanyon.id}/status`)?.body).toEqual({ status: "UNDER_CONTRACT" });
    await waitFor(() => expect(within(rowOf("Stone Canyon Modern")).getByText("Under contract")).toBeInTheDocument());
  });

  it("offers no status changes for a sold listing", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingsTable />);
    await user.click(await screen.findByRole("button", { name: "Actions for Tower Road Modern" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByText("Change status")).not.toBeInTheDocument();
  });

  it("reports a transition the API refuses", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ListingsTable />, { handlers: [failWith("post", "/agent/listings/:id/status", 409, "Cannot move a listing from ACTIVE to SOLD", "invalid_state")] });
    await user.click(await screen.findByRole("button", { name: "Actions for Stone Canyon Modern" }));
    await user.click(await screen.findByRole("menuitem", { name: "Take off market" }));
    expect(await screen.findByText("Cannot move a listing from ACTIVE to SOLD")).toBeInTheDocument();
  });

  it("shows a retryable error when listings fail to load", async () => {
    renderAs(AGENT, <ListingsTable />, { handlers: [failWith("get", "/agent/listings", 500, "Inventory unavailable")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Inventory unavailable");
  });
});

import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AGENT_PROFILES } from "@/mocks/seed";
import { BROKER, failWith, findToast, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { AgentsRoster } from "./agents-roster";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));

const olivia = AGENT_PROFILES.find((p) => p.email === "olivia@aurum.dev")!;
const rowOf = (name: string) => screen.getByText(name).closest("tr")!;

describe("<AgentsRoster />", () => {
  it("lists every agent with production and commission split", async () => {
    renderAs(BROKER, <AgentsRoster />);
    await screen.findByText("Olivia Laurent");
    expect(screen.getAllByRole("row")).toHaveLength(1 + AGENT_PROFILES.length);
    const row = rowOf("Olivia Laurent");
    expect(row).toHaveTextContent("olivia@aurum.dev");
    expect(row).toHaveTextContent("$312.4M");
    expect(row).toHaveTextContent("70%");
    expect(rowOf("Marcus Reed")).toHaveTextContent("65%");
    expect(within(row).getByRole("switch", { name: "Deactivate Olivia Laurent" })).toBeChecked();
  });

  it("deactivates an agent optimistically and confirms", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(BROKER, <AgentsRoster />);
    await user.click(await screen.findByRole("switch", { name: "Deactivate Olivia Laurent" }));
    expect(screen.getByRole("switch", { name: "Activate Olivia Laurent" })).not.toBeChecked();
    expect(await findToast("Olivia Laurent deactivated")).toBeInTheDocument();
    expect(requests.find("PATCH", `/broker/agents/${olivia.user_id}`)?.body).toEqual({ active: false });
  });

  it("rolls the switch back when the update fails", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <AgentsRoster />, { handlers: [failWith("patch", "/broker/agents/:id", 403, "You do not have access to this resource", "forbidden")] });
    await user.click(await screen.findByRole("switch", { name: "Deactivate Olivia Laurent" }));
    expect(await findToast("You do not have access to this resource")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Deactivate Olivia Laurent" })).toBeChecked();
  });

  it("edits an agent's commission split in basis points, validating the range", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(BROKER, <AgentsRoster />);
    await user.click(await screen.findByRole("button", { name: "Edit commission split for Olivia Laurent" }));
    const dialog = await screen.findByRole("dialog", { name: "Commission split" });
    const input = within(dialog).getByLabelText("Agent share (%)");
    expect(input).toHaveValue(70);
    expect(dialog).toHaveTextContent("Brokerage keeps 30%.");

    await user.clear(input);
    await user.type(input, "120");
    expect(within(dialog).getByText("Split must be between 0% and 100%")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Save split/ })).toBeDisabled();

    await user.clear(input);
    await user.type(input, "72.5");
    expect(dialog).toHaveTextContent("Brokerage keeps 27.5%.");
    await user.click(within(dialog).getByRole("button", { name: /Save split/ }));

    expect(await findToast("Olivia Laurent's split updated to 72.5%")).toBeInTheDocument();
    expect(requests.find("PATCH", `/broker/agents/${olivia.user_id}`)?.body).toEqual({ commission_split_bps: 7250 });
    await waitFor(() => expect(rowOf("Olivia Laurent")).toHaveTextContent("72.5%"));
  });

  it("invites a new agent after validating the form", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(BROKER, <AgentsRoster />);
    await screen.findByText("Olivia Laurent");
    await user.click(screen.getByRole("button", { name: /Invite agent/ }));
    const dialog = await screen.findByRole("dialog", { name: "Invite an agent" });
    await user.click(within(dialog).getByRole("button", { name: /Send invitation/ }));
    expect(await within(dialog).findByText("Enter the agent's name")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter a valid email")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);

    await user.type(within(dialog).getByLabelText("Full name"), "Elena Vasquez");
    await user.type(within(dialog).getByLabelText("Email"), "elena@aurum.dev");
    const split = within(dialog).getByLabelText("Agent commission split (%)");
    await user.clear(split);
    await user.type(split, "62.5");
    await user.click(within(dialog).getByRole("button", { name: /Send invitation/ }));

    expect(await findToast("Invitation sent to elena@aurum.dev")).toBeInTheDocument();
    expect(requests.find("POST", "/broker/agents")?.body).toEqual({ name: "Elena Vasquez", email: "elena@aurum.dev", title: "Associate Agent", commission_split_bps: 6250 });
    expect(await screen.findByText("Elena Vasquez")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explains when the invited agent is already on the roster", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <AgentsRoster />);
    await screen.findByText("Olivia Laurent");
    await user.click(screen.getByRole("button", { name: /Invite agent/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Full name"), "Olivia Laurent");
    await user.type(within(dialog).getByLabelText("Email"), "olivia@aurum.dev");
    await user.click(within(dialog).getByRole("button", { name: /Send invitation/ }));
    expect(await findToast("This agent is already on the roster")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows an empty roster", async () => {
    renderAs(BROKER, <AgentsRoster />, { handlers: [respondWith("/broker/agents", { data: [], next_cursor: null })] });
    expect(await screen.findByText("No agents yet")).toBeInTheDocument();
  });

  it("is off limits to agents", async () => {
    renderAs("olivia@aurum.dev", <AgentsRoster />);
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
  });
});

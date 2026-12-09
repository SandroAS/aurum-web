import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PRIVATE_ACCESS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccessQueue as Queue } from "./access-queue";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

// The app shell provides the tooltip context (see components/providers.tsx).
const AccessQueue = () => (
  <TooltipProvider delayDuration={0}>
    <Queue />
  </TooltipProvider>
);

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const henryRequest = PRIVATE_ACCESS.find((r) => r.client?.name === "Henry Caldwell")!;
const row = (name: string) => screen.getByText(name, { selector: "p" }).closest("li")!;

describe("<AccessQueue />", () => {
  it("lists pending requests with message and NDA state, with tab counts", async () => {
    renderAs(AGENT, <AccessQueue />);
    expect(await screen.findByText("Henry Caldwell")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Pending\s*2/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Approved\s*1/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /All\s*3/ })).toBeInTheDocument();

    expect(row("Henry Caldwell")).toHaveTextContent("“Family office purchase; can share proof of funds.”");
    expect(within(row("Henry Caldwell")).getByText("NDA signed")).toBeInTheDocument();
    expect(within(row("Isabella Moreau")).getByText("NDA pending")).toBeInTheDocument();
    expect(screen.queryByText("Charlotte Hayes")).not.toBeInTheDocument();
  });

  it("approves a client who signed the NDA", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <AccessQueue />);
    await user.click(within(await waitFor(() => row("Henry Caldwell"))).getByRole("button", { name: /Approve/ }));
    expect(await screen.findByText("Access granted to Henry Caldwell")).toBeInTheDocument();
    expect(requests.find("POST", `/private-access/${henryRequest.id}/approve`)).toBeDefined();
    await waitFor(() => expect(screen.queryByText("Henry Caldwell")).not.toBeInTheDocument());
    await user.click(screen.getByRole("tab", { name: /Approved\s*2/ }));
    expect(within(row("Henry Caldwell")).getByText("approved")).toBeInTheDocument();
    expect(within(row("Henry Caldwell")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("will not approve before the NDA is signed, but can deny", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <AccessQueue />);
    const isabella = await waitFor(() => row("Isabella Moreau"));
    expect(within(isabella).getByRole("button", { name: /Approve/ })).toBeDisabled();
    await user.hover(within(isabella).getByRole("button", { name: /Approve/ }).parentElement!);
    expect(await screen.findAllByText("The client must sign the NDA before you can approve.")).not.toHaveLength(0);

    await user.click(within(isabella).getByRole("button", { name: /Deny/ }));
    expect(await screen.findByText("Request denied")).toBeInTheDocument();
    expect(requests.find("POST", /\/private-access\/.+\/deny$/)).toBeDefined();
    await user.click(screen.getByRole("tab", { name: /Denied\s*1/ }));
    expect(within(row("Isabella Moreau")).getByText("denied")).toBeInTheDocument();
  });

  it("surfaces a refused decision", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <AccessQueue />, { handlers: [failWith("post", "/private-access/:id/:decision", 409, "The client must sign the NDA before approval", "invalid_state")] });
    await user.click(within(await waitFor(() => row("Henry Caldwell"))).getByRole("button", { name: /Approve/ }));
    expect(await screen.findByText("The client must sign the NDA before approval")).toBeInTheDocument();
  });

  it("shows an empty state when nothing matches the tab", async () => {
    renderAs(AGENT, <AccessQueue />, { handlers: [respondWith("/agent/private-access", { data: [], next_cursor: null })] });
    expect(await screen.findByText("No requests")).toBeInTheDocument();
  });

  it("shows a retryable error when requests fail to load", async () => {
    renderAs(AGENT, <AccessQueue />, { handlers: [failWith("get", "/agent/private-access", 500, "Access queue unavailable")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Access queue unavailable");
  });
});

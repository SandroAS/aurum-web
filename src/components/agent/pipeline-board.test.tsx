import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AGENT, failWith, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { PipelineBoard } from "./pipeline-board";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const column = (name: RegExp) => screen.getByRole("region", { name });
const leadsIn = (name: RegExp) => within(column(name)).queryAllByTestId("lead-card").map((c) => c.getAttribute("aria-label")!.split(",")[0]);

describe("<PipelineBoard />", () => {
  it("renders only the agent's own leads, grouped by stage and sorted by score", async () => {
    renderAs(AGENT, <PipelineBoard />);
    expect(await screen.findByRole("region", { name: "New column, 2 leads" })).toBeInTheDocument();
    expect(leadsIn(/^New column/)).toEqual(["Mei Tanaka", "Alexander Wu"]);
    expect(leadsIn(/^Qualified column/)).toEqual(["Isabella Moreau", "Amara Okafor", "Rafael Castillo"]);
    // Leads owned by another agent (Marcus) never leak into Olivia's board.
    expect(screen.queryByText("Charlotte Hayes")).not.toBeInTheDocument();
    // Header totals exclude closed stages.
    expect(screen.getByText("9")).toBeInTheDocument();
  });

  it("filters cards by name or email as the agent types", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <PipelineBoard />);
    await screen.findAllByTestId("lead-card");
    await user.type(screen.getByLabelText("Filter leads"), "henry.caldwell@");
    expect(screen.getAllByTestId("lead-card")).toHaveLength(1);
    expect(leadsIn(/^Touring column/)).toEqual(["Henry Caldwell"]);
    expect(within(column(/^New column/)).getByText("Drop leads here")).toBeInTheDocument();
  });

  it("opens the lead drawer and moves the lead to another stage from there", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <PipelineBoard />);
    await user.click(await screen.findByRole("button", { name: /^Alexander Wu, New/ }));

    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByRole("heading", { name: "Alexander Wu" })).toBeInTheDocument();
    await user.click(within(drawer).getByTestId("lead-stage-select"));
    await user.click(await screen.findByRole("option", { name: "Contacted" }));

    expect(await screen.findByText("Moved to Contacted")).toBeInTheDocument();
    const patch = requests.find("PATCH", /^\/agent\/leads\//);
    expect(patch?.body).toEqual({ stage: "CONTACTED" });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(leadsIn(/^Contacted column/)).toContain("Alexander Wu"));
    expect(leadsIn(/^New column/)).toEqual(["Mei Tanaka"]);
  });

  it("moves a card with the keyboard (space, arrows, space) and persists the new stage", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    // jsdom has no layout: give every column a 300px slot so dnd-kit can resolve collisions.
    const order = ["NEW", "CONTACTED", "QUALIFIED", "TOURING", "OFFER", "UNDER_CONTRACT", "CLOSED_WON", "CLOSED_LOST"];
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const col = this.closest("[data-testid^='pipeline-column-']");
      const i = col ? order.indexOf(col.getAttribute("data-testid")!.replace("pipeline-column-", "")) : 0;
      const isCol = col === this;
      const x = i * 300;
      const r = isCol ? { x, y: 0, width: 288, height: 600 } : { x: x + 8, y: 60, width: 272, height: 90 };
      return { ...r, left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height, toJSON: () => r } as DOMRect;
    });
    try {
      renderAs(AGENT, <PipelineBoard />);
      const card = await screen.findByRole("button", { name: /^Alexander Wu, New/ });
      card.focus();
      await user.keyboard(" ");
      for (let i = 0; i < 12; i++) await user.keyboard("{ArrowRight}");
      await user.keyboard(" ");
      expect(await screen.findByText("Moved to Contacted")).toBeInTheDocument();
      expect(requests.find("PATCH", /^\/agent\/leads\//)?.body).toEqual({ stage: "CONTACTED" });
      expect(leadsIn(/^Contacted column/)).toContain("Alexander Wu");
    } finally {
      spy.mockRestore();
    }
  });

  it("rolls the card back and explains why when the move is rejected", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <PipelineBoard />, { handlers: [failWith("patch", "/agent/leads/:id", 409, "Lead was updated elsewhere", "conflict")] });
    await user.click(await screen.findByRole("button", { name: /^Alexander Wu, New/ }));
    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByRole("heading", { name: "Alexander Wu" });
    await user.click(within(drawer).getByTestId("lead-stage-select"));
    await user.click(await screen.findByRole("option", { name: "Qualified" }));
    expect(await screen.findByText("Lead was updated elsewhere")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(leadsIn(/^New column/)).toContain("Alexander Wu"));
  });

  it("shows an empty state when the agent has no leads", async () => {
    renderAs(AGENT, <PipelineBoard />, { handlers: [respondWith("/agent/pipeline", { stages: [] })] });
    expect(await screen.findByText("No leads yet")).toBeInTheDocument();
  });

  it("shows a retryable error when the pipeline fails to load", async () => {
    renderAs(AGENT, <PipelineBoard />, { handlers: [failWith("get", "/agent/pipeline", 503, "Pipeline service unavailable")] });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Pipeline service unavailable");
    expect(within(alert).getByRole("button", { name: /Try again/ })).toBeInTheDocument();
  });
});

import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { AGENT, failWith, renderAs, respondWith } from "@/test/agent-broker";
import { AgentDashboard } from "./dashboard";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));
vi.mock("recharts", (orig) => import("@/test/agent-broker").then((m) => m.rechartsMock(orig)));

const kpi = (label: string) => within(screen.getByRole("region", { name: "Key metrics" })).getByText(label).closest("[data-slot='card']")!;
const card = (title: string) => screen.getByText(title).closest("[data-slot='card']") as HTMLElement;

describe("<AgentDashboard />", () => {
  it("shows the agent's KPIs computed from their own book", async () => {
    renderAs(AGENT, <AgentDashboard />);
    expect(await screen.findByText("Active listings")).toBeInTheDocument();
    expect(kpi("Active listings")).toHaveTextContent("9");
    expect(kpi("Open offers")).toHaveTextContent("2");
    expect(kpi("Pipeline value")).toHaveTextContent("$302M");
    expect(kpi("YTD volume")).toHaveTextContent("+18%");
  });

  it("ranks hot leads by score and links top listings to their insights", async () => {
    renderAs(AGENT, <AgentDashboard />);
    await screen.findByText("Julian Ashford");
    const leads = within(card("Hot leads")).getAllByRole("listitem");
    expect(leads.map((l) => l.querySelector("p")!.textContent)).toEqual(["Julian Ashford", "Henry Caldwell", "Isabella Moreau", "Mei Tanaka", "Amara Okafor"]);
    expect(leads[0]).toHaveTextContent("Julian Ashford");
    expect(leads[0]).toHaveTextContent("Under contract · Referral");

    const top = await within(card("Top listings")).findAllByRole("link");
    expect(top).toHaveLength(4);
    for (const a of top) expect(a.getAttribute("href")).toMatch(/^\/agent\/listings\/.+\?tab=insights$/);
  });

  it("says so when no showings are scheduled", async () => {
    renderAs(AGENT, <AgentDashboard />, {
      handlers: [
        respondWith("/agent/dashboard", {
          kpis: { active_listings: 0, pending_showings: 0, open_offers: 0, pipeline_value_cents: 0, ytd_volume_cents: 0, ytd_commission_cents: 0 },
          upcoming_showings: [],
          hot_leads: [],
          recent_activity: [{ id: "a1", kind: "offer", title: "New offer on Roxbury", body: "Cash, 30-day close", link: "/agent/offers", created_at: new Date().toISOString() }],
        }),
      ],
    });
    expect(await screen.findByText("No showings scheduled.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New offer on Roxbury" })).toHaveAttribute("href", "/agent/offers");
    expect(screen.getByText("Cash, 30-day close")).toBeInTheDocument();
  });

  it("lists upcoming showings with time, client and format", async () => {
    renderAs(AGENT, <AgentDashboard />);
    const showings = card("Upcoming showings");
    const items = await within(showings).findAllByRole("listitem");
    expect(items.length).toBeGreaterThan(0);
    expect(items[0]).toHaveTextContent(/(In person|Video)/);
  });

  it("shows a retryable error when the dashboard fails to load", async () => {
    renderAs(AGENT, <AgentDashboard />, { handlers: [failWith("get", "/agent/dashboard", 500, "Dashboard unavailable")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Dashboard unavailable");
  });
});

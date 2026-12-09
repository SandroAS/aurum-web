import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { BROKER, failWith, renderAs, respondWith } from "@/test/agent-broker";
import { BrokerOverview } from "./broker-overview";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("recharts", (orig) => import("@/test/agent-broker").then((m) => m.rechartsMock(orig)));

const card = (title: string) => screen.getByText(title).closest("[data-slot='card']") as HTMLElement;

describe("<BrokerOverview />", () => {
  it("shows brokerage KPIs and both monthly charts", async () => {
    renderAs(BROKER, <BrokerOverview />);
    expect(await screen.findByText("GCI YTD")).toBeInTheDocument();
    expect(card("Conversion")).toHaveTextContent("18.4%");
    expect(screen.getByRole("img", { name: "Monthly sales volume and gross commission income" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Deals closed per month" })).toBeInTheDocument();
  });

  it("ranks agents by closed volume with their share", async () => {
    renderAs(BROKER, <BrokerOverview />);
    const rows = await within(card("Agent leaderboard")).findAllByRole("listitem");
    expect(rows.map((r) => r.querySelector("p")!.textContent)).toEqual(["Olivia Laurent", "Marcus Reed", expect.any(String)]);
    expect(rows[0]).toHaveTextContent("$312.4M");
    expect(rows[0]).toHaveTextContent("14 deals");
    expect(rows[0]).toHaveTextContent(/\d+% of volume/);
  });

  it("breaks inventory down by status, skipping empty statuses", async () => {
    renderAs(BROKER, <BrokerOverview />, {
      handlers: [
        respondWith("/broker/overview", {
          kpis: { gci_ytd_cents: 0, volume_ytd_cents: 0, active_listings: 3, under_contract: 0, avg_days_on_market: 21, conversion_rate: 0.2 },
          volume_by_month: [],
          leaderboard: [],
          listings_by_status: { ACTIVE: 3, SOLD: 1, DRAFT: 0, COMING_SOON: 0 },
        }),
      ],
    });
    const inventory = card("Inventory by status");
    const rows = await within(inventory).findAllByRole("listitem");
    expect(rows.map((li) => li.textContent)).toEqual(["Active375%", "Sold125%"]);
    expect(inventory).toHaveTextContent("4listings");
    expect(within(inventory).getByRole("img", { name: "Listings by status" })).toBeInTheDocument();
  });

  it("shows a retryable error when the overview fails", async () => {
    renderAs(BROKER, <BrokerOverview />, { handlers: [failWith("get", "/broker/overview", 500, "Reporting is down")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Reporting is down");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { cardByTitle, statCard } from "@/test/portal";
import { PmOverview } from "./pm-overview";

vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

describe("<PmOverview />", () => {
  beforeEach(() => {
    freshDb();
    proxyAs("manager@aurum.dev");
  });

  it("summarises the portfolio's KPIs, maintenance and occupancy", async () => {
    renderWithProviders(
      <TooltipProvider>
        <PmOverview />
      </TooltipProvider>,
    );
    expect(await screen.findByText("Units")).toBeInTheDocument();
    expect(statCard("Units")).toHaveTextContent("10");
    expect(await within(statCard("Units")).findByText("3 properties")).toBeInTheDocument();
    expect(statCard("Occupancy")).toHaveTextContent("70%");
    expect(statCard("Overdue")).toHaveTextContent("$12K");
    expect(statCard("Open maintenance")).toHaveTextContent("5");
    expect(screen.getByRole("img", { name: "Rent billed versus collected by month" })).toBeInTheDocument();

    const maintenance = within(cardByTitle("Maintenance")).getAllByRole("listitem");
    expect(maintenance.map((li) => li.textContent)).toEqual(["Open2", "Assigned1", "In progress2", "Resolved1", "Closed1", "Open maintenance board →"]);

    const occupancy = cardByTitle("Occupancy map");
    expect(within(occupancy).getByLabelText("Unit 302: Vacant")).toBeInTheDocument();
    expect(within(occupancy).getByLabelText("Unit Villa 2: Maintenance")).toBeInTheDocument();
  });

  it("shows an error state when the overview fails", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(
      <TooltipProvider>
        <PmOverview />
      </TooltipProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
  });
});

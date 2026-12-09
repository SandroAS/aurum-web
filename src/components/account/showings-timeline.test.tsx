import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { ShowingsTimeline } from "./showings-timeline";

vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

describe("<ShowingsTimeline />", () => {
  beforeEach(() => {
    freshDb();
    proxyAs("client@aurum.dev");
  });

  it("splits tours into upcoming (soonest first) and past", async () => {
    renderWithProviders(<ShowingsTimeline />);
    const upcoming = (await screen.findByRole("heading", { name: "Upcoming" })).closest("section")!;
    const past = screen.getByRole("heading", { name: "Past" }).closest("section")!;

    const next = within(upcoming).getAllByRole("listitem").filter((li) => li.parentElement?.tagName === "OL");
    expect(next.map((li) => within(li).getByRole("link").textContent)).toEqual([expect.stringContaining("Carbon Beach House"), expect.stringContaining("Stone Canyon Modern")]);
    expect(next[0]).toHaveTextContent("Confirmed");
    expect(next[0]).toHaveTextContent("In-person showing");
    expect(next[1]).toHaveTextContent("Requested");
    expect(next[1]).toHaveTextContent("Your requested times");
    expect(next[1]).toHaveTextContent("“Flexible on time — please include the guest house.”");

    expect(past).toHaveTextContent("Franklin Street Penthouse");
    expect(past).toHaveTextContent("Private video tour");
    expect(within(past).getByLabelText("Rated 5 of 5")).toBeInTheDocument();
    expect(past).toHaveTextContent("Breathtaking terraces. Considering an offer.");
  });

  it("shows an empty state for users who have not requested a tour", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<ShowingsTimeline />);
    expect(await screen.findByText("No showings yet")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Upcoming" })).not.toBeInTheDocument();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { NOW, OFFERS } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { cardByTitle, freezeDate, statCard } from "@/test/portal";
import { AccountDashboard } from "./dashboard";

vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/account" }));

const stat = statCard;

describe("<AccountDashboard />", () => {
  beforeEach(() => {
    freshDb();
    freezeDate(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it("gives a buyer their negotiation, escrow and next showing at a glance", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(<AccountDashboard firstName="Charlotte" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Good (morning|afternoon|evening), Charlotte\.$/);
    expect(await screen.findByText(/Your offer on Franklin Street Penthouse is countered — the next move is with the sellers\./)).toBeInTheDocument();
    expect(await screen.findByText(/You have 3 unread updates\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Review negotiation/ })).toHaveAttribute("href", `/account/offers?offer=${OFFERS[0]!.id}`);

    expect(await within(stat("Saved homes")).findByText("4")).toBeInTheDocument();
    expect(within(stat("Upcoming showings")).getByText("2")).toBeInTheDocument();
    expect(within(stat("Active offers")).getByText("$23,400,000 current")).toBeInTheDocument();
    expect(within(stat("Escrow progress")).getByText("2/7")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Broad Beach Pavilion" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open tracker/ })).toHaveAttribute("href", expect.stringMatching(/^\/account\/deals\//));
    expect(within(cardByTitle("Active offer")).getByRole("link", { name: /View thread/ })).toBeInTheDocument();
    const next = cardByTitle("Next showing");
    expect(next).toHaveTextContent("Carbon Beach House");
    expect(next).toHaveTextContent("In person · with");
    expect(within(cardByTitle("Recent updates")).getAllByRole("listitem")).toHaveLength(4);
    expect(await screen.findAllByTestId("listing-card")).toHaveLength(3);
    // tenant-only sections stay hidden
    expect(screen.queryByText("Your residence")).not.toBeInTheDocument();
  });

  it("gives a tenant rent, lease and maintenance at a glance", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<AccountDashboard firstName="Daniel" />);

    expect(await screen.findByText(/Welcome home to The Canon Residences\./)).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Pay December rent/ })).toHaveAttribute("href", "/account/rent");
    expect(await within(stat("Next rent")).findByText("$32,000")).toBeInTheDocument();
    expect(within(stat("Open requests")).getByText("2")).toBeInTheDocument();
    expect(within(stat("Autopay")).getByText("Off")).toBeInTheDocument();
    expect(screen.queryByText("Saved homes")).not.toBeInTheDocument();

    const residence = cardByTitle("Your residence");
    expect(residence).toHaveTextContent("Unit PH-A · $32,000/mo");
    expect(residence).toHaveTextContent("December 2026");
    expect(residence).toHaveTextContent("2 open maintenance requests");
    expect(cardByTitle("Next showing")).toHaveTextContent("No upcoming showings");
  });

  it("falls back to a neutral welcome for a brand-new account", async () => {
    proxyAs("marcus@aurum.dev");
    renderWithProviders(<AccountDashboard firstName="Marcus" />);
    expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
    expect(screen.getByText("Your private view of every home, showing and offer.")).toBeInTheDocument();
    expect(within(stat("Active offers")).getByText("no open offers")).toBeInTheDocument();
    expect(within(stat("Escrow progress")).getByText("no deal in escrow")).toBeInTheDocument();
  });
});

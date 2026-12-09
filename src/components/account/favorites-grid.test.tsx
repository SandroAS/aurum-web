import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests } from "@/test/portal";
import { FavoritesGrid } from "./favorites-grid";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/account/favorites" }));

describe("<FavoritesGrid />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("client@aurum.dev");
  });

  it("shows saved homes with their combined list value", async () => {
    renderWithProviders(<FavoritesGrid />);
    const cards = await screen.findAllByTestId("listing-card");
    expect(cards).toHaveLength(4);
    expect(screen.getByText(/^4 saved homes · \$[\d.]+M in combined list value$/)).toBeInTheDocument();
    expect(within(cards[0]!).getByRole("link")).toHaveAttribute("href", expect.stringMatching(/^\/listings\//));
  });

  it("removes a home when the heart is toggled off", async () => {
    const rec = recordRequests();
    renderWithProviders(<FavoritesGrid />);
    const heart = await screen.findByRole("button", { name: "Remove Carbon Beach House from favorites" });
    await waitFor(() => expect(heart).toHaveAttribute("aria-pressed", "true"));
    await userEvent.click(heart);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Removed from favorites"));
    await waitFor(() => expect(screen.getAllByTestId("listing-card")).toHaveLength(3));
    const [del] = await rec.writes(/^\/me\/favorites\//);
    expect(del!.method).toBe("DELETE");
    rec.stop();
  });

  it("invites the user to browse when nothing is saved", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<FavoritesGrid />);
    expect(await screen.findByText("No favorites yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse homes" })).toHaveAttribute("href", "/search");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { server } from "@/mocks/node";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests } from "@/test/portal";
import { SavedSearches } from "./saved-searches";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const card = (name: string) => screen.getByRole("heading", { name }).closest("li")!;

describe("<SavedSearches />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("client@aurum.dev");
  });

  it("describes each search's filters in plain language and links to run it", async () => {
    renderWithProviders(<SavedSearches />);
    await screen.findByRole("heading", { name: "Malibu oceanfront" });

    const malibu = card("Malibu oceanfront");
    expect(malibu).toHaveTextContent("2 new");
    expect(within(malibu).getByText("Malibu")).toBeInTheDocument();
    expect(within(malibu).getByText("4+ beds")).toBeInTheDocument();
    expect(within(malibu).getByText("Ocean view")).toBeInTheDocument();
    expect(malibu).toHaveTextContent("Instant alerts");
    expect(within(malibu).getByRole("link", { name: "Run search" })).toHaveAttribute("href", "/search?beds=4&neighborhood=Malibu&features=Ocean+view");

    const tribeca = card("Tribeca penthouses under $30M");
    expect(within(tribeca).getByText("Penthouse")).toBeInTheDocument();
    expect(within(tribeca).getByText("Any – $30M")).toBeInTheDocument();
    expect(tribeca).toHaveTextContent("Daily digest");
    expect(tribeca).not.toHaveTextContent("new");
  });

  it("deletes a saved search", async () => {
    const rec = recordRequests();
    renderWithProviders(<SavedSearches />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete saved search Malibu oceanfront" }));
    expect(screen.queryByRole("heading", { name: "Malibu oceanfront" })).not.toBeInTheDocument(); // optimistic
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved search deleted"));
    const [del] = await rec.writes();
    expect(del!.method).toBe("DELETE");
    expect(del!.path).toMatch(/^\/me\/saved-searches\/.+/);
    expect(screen.getByRole("heading", { name: "Tribeca penthouses under $30M" })).toBeInTheDocument();
    rec.stop();
  });

  it("restores the search when the delete fails", async () => {
    server.use(http.delete("*/api/proxy/me/saved-searches/:id", () => HttpResponse.json({ error: { code: "internal_error", message: "Try again later" } }, { status: 500 })));
    renderWithProviders(<SavedSearches />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete saved search Malibu oceanfront" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again later"));
    expect(await screen.findByRole("heading", { name: "Malibu oceanfront" })).toBeInTheDocument();
  });

  it("points to the search page when nothing is saved", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<SavedSearches />);
    expect(await screen.findByText("No saved searches")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start a search" })).toHaveAttribute("href", "/search");
  });
});

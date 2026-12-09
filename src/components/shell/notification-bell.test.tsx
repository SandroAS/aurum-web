import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { NotificationBell } from "./notification-bell";

vi.mock("@/lib/api/browser", () => import("@/test/bff").then((m) => m.browserApiModule()));

beforeEach(() => freshDb());

describe("NotificationBell", () => {
  it("announces the unread count and lists notifications as links", async () => {
    proxyAs("client@aurum.dev");
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell />);
    const bell = await screen.findByRole("button", { name: "Notifications, 3 unread" });
    await user.click(bell);
    const offer = await screen.findByRole("link", { name: /Counter-offer received/ });
    expect(offer).toHaveAttribute("href", "/account/offers");
  });

  it("marks everything read and refreshes the badge", async () => {
    proxyAs("tenant@aurum.dev");
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell />);
    await user.click(await screen.findByRole("button", { name: "Notifications, 2 unread" }));
    await user.click(await screen.findByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Mark all read" })).not.toBeInTheDocument();
  });

  it("shows an empty state when there is nothing new", async () => {
    proxyAs("marcus@aurum.dev");
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell />);
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("You're all caught up.")).toBeInTheDocument();
  });
});

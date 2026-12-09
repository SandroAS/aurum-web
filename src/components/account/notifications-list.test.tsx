import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { server } from "@/mocks/node";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests } from "@/test/portal";
import { NotificationsList } from "./notifications-list";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

describe("<NotificationsList />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("client@aurum.dev");
  });

  it("lists notifications with unread markers and deep links", async () => {
    renderWithProviders(<NotificationsList />);
    expect(await screen.findByText("Counter-offer received")).toBeInTheDocument();
    expect(screen.getByText("3 unread")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Unread")).toHaveLength(3);
    expect(screen.getAllByLabelText("Read")).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Open" })[0]).toHaveAttribute("href", "/account/offers");
  });

  it("marks a single notification as read", async () => {
    const rec = recordRequests();
    renderWithProviders(<NotificationsList />);
    const [first] = await screen.findAllByRole("button", { name: "Mark as read" });
    await userEvent.click(first!);
    expect(screen.getByText("2 unread")).toBeInTheDocument();
    const [req] = await rec.writes(/\/me\/notifications\/read$/);
    expect(req!.body).toEqual({ ids: [expect.any(String)] });
    rec.stop();
  });

  it("opening an unread notification marks it read", async () => {
    const rec = recordRequests();
    renderWithProviders(<NotificationsList />);
    const [open] = await screen.findAllByRole("link", { name: "Open" });
    open!.addEventListener("click", (e) => e.preventDefault()); // stay in jsdom
    await userEvent.click(open!);
    expect(screen.getByText("2 unread")).toBeInTheDocument();
    expect(await rec.writes(/read$/)).toHaveLength(1);
    rec.stop();
  });

  it("marks everything read in one request", async () => {
    const rec = recordRequests();
    renderWithProviders(<NotificationsList />);
    await userEvent.click(await screen.findByRole("button", { name: /Mark all read/ }));
    expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Unread")).not.toBeInTheDocument();
    const [req] = await rec.writes(/read$/);
    expect(req!.body).toEqual({ ids: "all" });
    rec.stop();
  });

  it("rolls back and reports when marking read fails", async () => {
    server.use(http.post("*/api/proxy/me/notifications/read", () => HttpResponse.json({ error: { code: "internal_error", message: "Inbox unavailable" } }, { status: 500 })));
    renderWithProviders(<NotificationsList />);
    await userEvent.click(await screen.findByRole("button", { name: /Mark all read/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Inbox unavailable"));
    expect(await screen.findByText("3 unread")).toBeInTheDocument();
  });

  it("shows an empty inbox", async () => {
    proxyAs("marcus@aurum.dev");
    renderWithProviders(<NotificationsList />);
    expect(await screen.findByText("Nothing here yet")).toBeInTheDocument();
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument();
  });
});

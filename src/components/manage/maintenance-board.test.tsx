import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { server } from "@/mocks/node";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests } from "@/test/portal";
import { MaintenanceBoard } from "./maintenance-board";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const column = (status: string) => screen.getByTestId(`maintenance-column-${status}`);
const titles = (status: string) => within(column(status)).queryAllByTestId("maintenance-card").map((c) => c.querySelector("p")!.textContent);

describe("<MaintenanceBoard />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("manager@aurum.dev");
  });

  it("groups tickets by status with emergencies first", async () => {
    renderWithProviders(<MaintenanceBoard />);
    await screen.findAllByTestId("maintenance-card");
    expect(screen.getByRole("region", { name: "Open (2)" })).toBeInTheDocument();
    expect(titles("OPEN")).toEqual(["Pool pump noise", "Terrace lighting flickering"]); // High before Normal
    expect(titles("IN_PROGRESS")).toEqual(["AC not cooling — Villa 2", "Wine fridge temperature alarm"]); // Emergency first
    expect(titles("CLOSED")).toEqual(["Kitchen faucet drip"]);
    expect(screen.getByText("1 emergency open")).toBeInTheDocument();
  });

  it("moves a ticket with the card menu", async () => {
    const rec = recordRequests();
    renderWithProviders(<MaintenanceBoard />);
    await userEvent.click(await screen.findByRole("button", { name: "Move Pool pump noise" }));
    expect(screen.queryByRole("menuitem", { name: "Open" })).not.toBeInTheDocument(); // current status is not offered
    await userEvent.click(await screen.findByRole("menuitem", { name: "In progress" }));

    await waitFor(() => expect(titles("IN_PROGRESS")).toContain("Pool pump noise"));
    expect(titles("OPEN")).toEqual(["Terrace lighting flickering"]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Moved to In progress"));
    const [patch] = await rec.writes(/^\/pm\/maintenance\//);
    expect(patch).toMatchObject({ method: "PATCH", body: { status: "IN_PROGRESS" } });
    rec.stop();
  });

  it("puts the ticket back when the move fails", async () => {
    server.use(http.patch("*/api/proxy/pm/maintenance/:id", () => HttpResponse.json({ error: { code: "invalid_state", message: "Ticket is locked" } }, { status: 409 })));
    renderWithProviders(<MaintenanceBoard />);
    await userEvent.click(await screen.findByRole("button", { name: "Move Pool pump noise" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Resolved" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ticket is locked"));
    await waitFor(() => expect(titles("OPEN")).toContain("Pool pump noise"));
    expect(titles("RESOLVED")).not.toContain("Pool pump noise");
  });

  it("assigns a vendor and records a cost from the ticket sheet", async () => {
    const rec = recordRequests();
    renderWithProviders(<MaintenanceBoard />);
    await userEvent.click(await screen.findByRole("button", { name: /^Terrace lighting flickering, Normal priority/ }));
    const sheet = await screen.findByRole("dialog", { name: "Terrace lighting flickering" });
    expect(sheet).toHaveTextContent("Two of the terrace sconces flicker after sunset.");

    await userEvent.type(within(sheet).getByLabelText("Vendor name"), "Bel Air Electric");
    expect(within(sheet).getByText("Provide both vendor name and phone")).toBeInTheDocument();
    await userEvent.type(within(sheet).getByLabelText("Vendor phone"), "+1 (310) 555-0100");
    await userEvent.type(within(sheet).getByLabelText("Cost (USD)"), "250");
    await userEvent.click(within(sheet).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ticket updated"));
    const [patch] = await rec.writes(/^\/pm\/maintenance\//);
    // Assigning a vendor to an open ticket moves it to "Assigned".
    expect(patch!.body).toEqual({ priority: "NORMAL", status: "ASSIGNED", cost_cents: 25_000, vendor: { name: "Bel Air Electric", phone: "+1 (310) 555-0100" } });
    await waitFor(() => expect(titles("ASSIGNED")).toContain("Terrace lighting flickering"));
    rec.stop();
  });

  it("opens a ticket from the keyboard and rejects a negative cost", async () => {
    const rec = recordRequests();
    renderWithProviders(<MaintenanceBoard />);
    const card = await screen.findByRole("button", { name: /^Gate keypad unresponsive/ });
    card.focus();
    await userEvent.keyboard("{Enter}");
    const sheet = await screen.findByRole("dialog", { name: "Gate keypad unresponsive" });
    expect(within(sheet).getByText(/Currently \$420/)).toBeInTheDocument();
    const cost = within(sheet).getByLabelText("Cost (USD)");
    await userEvent.clear(cost);
    await userEvent.type(cost, "-5");
    expect(within(sheet).getByText("Enter a positive amount")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Save changes" }));
    expect(await rec.writes()).toHaveLength(0);
    rec.stop();
  });

  it("shows an empty board and API errors", async () => {
    server.use(http.get("*/api/proxy/pm/maintenance", () => HttpResponse.json({ data: [], next_cursor: null })));
    const { unmount } = renderWithProviders(<MaintenanceBoard />);
    expect(await screen.findByText("No maintenance requests")).toBeInTheDocument();
    unmount();

    proxyAs("tenant@aurum.dev");
    renderWithProviders(<MaintenanceBoard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
  });
});

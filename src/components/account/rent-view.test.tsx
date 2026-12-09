import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { server } from "@/mocks/node";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests } from "@/test/portal";
import { RentView } from "./rent-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("<RentView />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("tenant@aurum.dev");
  });

  it("summarises the lease, the balance due and every rent invoice", async () => {
    renderWithProviders(<RentView />);
    expect(await screen.findByText("The Canon Residences")).toBeInTheDocument();
    expect(screen.getByText("Unit PH-A")).toBeInTheDocument();
    expect(screen.getByText("Day 1 of each month")).toBeInTheDocument();
    expect(screen.getByText("Balance due").nextElementSibling).toHaveTextContent("$32,000");
    expect(screen.getByText("1 open invoice")).toBeInTheDocument();
    expect(screen.getByText("Autopay is off")).toBeInTheDocument();

    const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(6); // Jul → Dec 2026, newest first
    expect(rows[0]).toHaveTextContent("December 2026");
    expect(within(rows[0]!).getByRole("button", { name: "Pay $32,000" })).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("Paid");
    expect(within(rows[1]!).queryByRole("button")).not.toBeInTheDocument();
  });

  it("pays an open invoice with an Idempotency-Key and shows it processing", async () => {
    const rec = recordRequests();
    renderWithProviders(<RentView />);
    await userEvent.click(await screen.findByRole("button", { name: "Pay $32,000" }));

    const dialog = await screen.findByRole("dialog", { name: "Pay rent" });
    expect(dialog).toHaveTextContent("December 2026 · The Canon Residences · Unit PH-A");
    expect(within(dialog).getByText("Monthly rent")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Pay $32,000" }));

    expect(await within(dialog).findByText("Processing $32,000")).toBeInTheDocument();
    const [pay] = await rec.writes(/^\/rent-invoices\/[^/]+\/pay$/);
    expect(pay!.method).toBe("POST");
    expect(pay!.headers.get("idempotency-key")).toMatch(UUID);
    expect(toast.success).toHaveBeenCalledWith("Payment submitted — settling with the bank");
    rec.stop();
  });

  it("turns autopay on and confirms the draft day", async () => {
    const rec = recordRequests();
    renderWithProviders(<RentView />);
    const toggle = await screen.findByRole("switch", { name: /Autopay/ });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);

    expect(toggle).toBeChecked(); // optimistic
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Autopay on — rent drafts on day 1"));
    const [patch] = await rec.writes(/^\/me\/leases\//);
    expect(patch).toMatchObject({ method: "PATCH", body: { autopay: true } });
    expect(await screen.findByText("Autopay is on")).toBeInTheDocument();
    rec.stop();
  });

  it("rolls the autopay switch back when the API rejects the change", async () => {
    server.use(http.patch("*/api/proxy/me/leases/:id", () => HttpResponse.json({ error: { code: "internal_error", message: "Bank link unavailable" } }, { status: 500 })));
    renderWithProviders(<RentView />);
    const toggle = await screen.findByRole("switch", { name: /Autopay/ });
    await userEvent.click(toggle);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Bank link unavailable"));
    await waitFor(() => expect(toggle).not.toBeChecked());
  });

  it("shows an empty state to users without a lease", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(<RentView />);
    expect(await screen.findByText("No active lease")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("offers a retry when leases fail to load", async () => {
    let fail = true;
    server.use(
      http.get("*/api/proxy/me/leases", () => (fail ? HttpResponse.json({ error: { code: "internal_error", message: "Upstream timeout" } }, { status: 503 }) : undefined)),
    );
    renderWithProviders(<RentView />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Upstream timeout");
    fail = false;
    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The Canon Residences")).toBeInTheDocument();
  });
});

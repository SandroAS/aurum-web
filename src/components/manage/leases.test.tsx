import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { NOW } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { freezeDate, recordRequests } from "@/test/portal";
import { LeasesTable } from "./leases";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const rowFor = (tenant: string) => screen.getByText(tenant).closest("tr")!;

describe("<LeasesTable />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    freezeDate(NOW);
    proxyAs("manager@aurum.dev");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("lists drafts first with rent, deposit and autopay", async () => {
    renderWithProviders(<LeasesTable />);
    await screen.findByText("Ava Thompson");
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(7);
    expect(rows[0]).toHaveTextContent("Ava Thompson");
    expect(rows[0]).toHaveTextContent("Draft");
    expect(within(rows[0]!).getByRole("button", { name: "Activate" })).toBeInTheDocument();
    const james = rowFor("tenant@aurum.dev");
    expect(james).toHaveTextContent("The Canon Residences · PH-A");
    expect(james).toHaveTextContent("$32,000$64,000 deposit");
    expect(within(james).getByRole("button", { name: "End" })).toBeInTheDocument();
  });

  it("activates a draft lease", async () => {
    const rec = recordRequests();
    renderWithProviders(<LeasesTable />);
    await userEvent.click(within(rowFor(await screen.findByText("Ava Thompson").then((e) => e.textContent!))).getByRole("button", { name: "Activate" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Lease activated for Ava Thompson"));
    await waitFor(() => expect(rowFor("Ava Thompson")).toHaveTextContent("Active"));
    expect((await rec.writes()).map((r) => r.path)).toEqual([expect.stringMatching(/^\/pm\/leases\/.+\/activate$/)]);
    rec.stop();
  });

  it("ends an active lease only after confirmation", async () => {
    const rec = recordRequests();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderWithProviders(<LeasesTable />);
    await screen.findByText("tenant@aurum.dev");
    const end = within(rowFor("tenant@aurum.dev")).getByRole("button", { name: "End" });

    await userEvent.click(end);
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/^End the lease for .+\? The unit becomes vacant\.$/));
    expect(await rec.writes()).toHaveLength(0);

    await userEvent.click(end);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Lease ended for unit PH-A"));
    await waitFor(() => expect(rowFor("tenant@aurum.dev")).toHaveTextContent("Ended"));
    expect((await rec.writes()).map((r) => r.path)).toEqual([expect.stringMatching(/\/end$/)]);
    rec.stop();
  });

  it("validates a new lease", async () => {
    renderWithProviders(<LeasesTable />);
    await userEvent.click(screen.getByRole("button", { name: /New lease/ }));
    const dialog = await screen.findByRole("dialog", { name: "New lease" });
    const end = within(dialog).getByLabelText("End");
    await userEvent.clear(end);
    await userEvent.type(end, "2026-01-01");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create draft" }));
    expect(await within(dialog).findByText("Choose a unit", { selector: "p" })).toBeInTheDocument();
    expect(within(dialog).getByText("Enter the tenant's email")).toBeInTheDocument();
    expect(within(dialog).getByText("End must be after start")).toBeInTheDocument();
  });

  it("creates a draft lease for a vacant unit, pre-filling rent and deposit", async () => {
    const rec = recordRequests();
    renderWithProviders(<LeasesTable />);
    await userEvent.click(screen.getByRole("button", { name: /New lease/ }));
    const dialog = await screen.findByRole("dialog", { name: "New lease" });
    expect(within(dialog).getByLabelText("Start")).toHaveValue("2026-12-02");

    await userEvent.click(within(dialog).getByRole("combobox", { name: "Unit" }));
    expect(await screen.findByRole("option", { name: "PH-A · $32,000/mo · Occupied" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("option", { name: "302 · $17,800/mo · Vacant" }));
    expect(within(dialog).getByLabelText("Monthly rent (USD)")).toHaveValue(17_800);
    expect(within(dialog).getByLabelText("Security deposit (USD)")).toHaveValue(35_600);

    await userEvent.type(within(dialog).getByLabelText("Tenant email"), "new.tenant@example.com");
    const dueDay = within(dialog).getByLabelText("Rent due day");
    await userEvent.clear(dueDay);
    await userEvent.type(dueDay, "5");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create draft" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Draft lease created", { description: "Activate it once the tenant has signed." }));
    const [post] = await rec.writes(/^\/pm\/leases$/);
    expect(post!.body).toEqual({ unit_id: expect.any(String), tenant_email: "new.tenant@example.com", start_date: "2026-12-02", end_date: "2027-12-02", rent_cents: 1_780_000, deposit_cents: 3_560_000, due_day: 5 });
    expect(await screen.findByText("new.tenant")).toBeInTheDocument();
    rec.stop();
  });

  it("shows API errors", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(<LeasesTable />);
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
  });
});

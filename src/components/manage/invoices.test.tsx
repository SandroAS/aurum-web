import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { NOW } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { freezeDate, recordRequests, statCard } from "@/test/portal";
import { InvoicesTable } from "./invoices";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const stat = statCard;
// `hidden`: the table stays queryable while a modal dialog marks the page aria-hidden.
const bodyRows = () => within(screen.getByRole("table", { hidden: true })).getAllByRole("row", { hidden: true }).slice(1);

describe("<InvoicesTable />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    freezeDate(NOW); // Dec 2026 → "next period" is Jan 2027
    proxyAs("manager@aurum.dev");
  });
  afterEach(() => vi.useRealTimers());

  it("shows billing and collection totals for every invoice", async () => {
    renderWithProviders(<InvoicesTable />);
    await waitFor(() => expect(bodyRows()).toHaveLength(36)); // 6 active leases × 6 months
    expect(stat("Billed")).toHaveTextContent("36 invoices");
    expect(stat("Overdue")).toHaveTextContent("$12K"); // unit 201: $11,200 Nov rent + 5% late fee, compact
    expect(bodyRows()[0]).toHaveTextContent("Dec 2026");
  });

  it("filters by status through the API", async () => {
    const rec = recordRequests();
    renderWithProviders(<InvoicesTable />);
    await waitFor(() => expect(bodyRows()).toHaveLength(36));
    await userEvent.click(screen.getByRole("combobox", { name: "Filter by status" }));
    await userEvent.click(await screen.findByRole("option", { name: "Overdue" }));

    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(bodyRows()[0]).toHaveTextContent("Nov 2026");
    expect(bodyRows()[0]).toHaveTextContent("Overdue");
    expect(rec.reads(/^\/pm\/rent-invoices$/).some((r) => r.search.get("status") === "OVERDUE")).toBe(true);

    await userEvent.click(screen.getByRole("combobox", { name: "Filter by status" }));
    await userEvent.click(await screen.findByRole("option", { name: "Void" }));
    expect(await screen.findByText("No invoices match")).toBeInTheDocument();
    rec.stop();
  });

  it("generates next month's invoices and is idempotent when run again", async () => {
    const rec = recordRequests();
    renderWithProviders(<InvoicesTable />);
    await userEvent.click(screen.getByRole("button", { name: /Generate invoices/ }));
    const dialog = await screen.findByRole("dialog", { name: "Generate rent invoices" });
    expect(within(dialog).getByLabelText("Period")).toHaveValue("2027-01");

    await userEvent.click(within(dialog).getByRole("button", { name: "Generate" }));
    const result = await within(dialog).findByRole("status");
    expect(result).toHaveTextContent("6created");
    expect(result).toHaveTextContent("0skipped (already invoiced)");
    expect(toast.success).toHaveBeenCalledWith("6 invoices generated for Jan 2027");
    await waitFor(() => expect(bodyRows()).toHaveLength(42)); // table refreshed

    await userEvent.click(within(dialog).getByRole("button", { name: "Run again" }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent("0created"));
    expect(within(dialog).getByRole("status")).toHaveTextContent("6skipped");
    expect(toast.success).toHaveBeenLastCalledWith("0 invoices generated for Jan 2027");

    const posts = await rec.writes(/\/pm\/rent-invoices\/generate$/);
    expect(posts.map((p) => p.body)).toEqual([{ period: "2027-01" }, { period: "2027-01" }]);
    rec.stop();
  });

  it("warns when the period was already invoiced and blocks invalid periods", async () => {
    renderWithProviders(<InvoicesTable />);
    await waitFor(() => expect(bodyRows()).toHaveLength(36));
    await userEvent.click(screen.getByRole("button", { name: /Generate invoices/ }));
    const dialog = await screen.findByRole("dialog");
    const period = within(dialog).getByLabelText("Period");
    await userEvent.clear(period);
    expect(within(dialog).getByRole("button", { name: "Generate" })).toBeDisabled();
    await userEvent.type(period, "2026-12");
    expect(within(dialog).getByText(/Invoices already exist for this period/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Generate" })).toBeEnabled();
  });

  it("reports generation failures", async () => {
    proxyAs("client@aurum.dev"); // not a property manager
    renderWithProviders(<InvoicesTable />);
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
    await userEvent.click(screen.getByRole("button", { name: /Generate invoices/ }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("You do not have access to this resource"));
  });
});

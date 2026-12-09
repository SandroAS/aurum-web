import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { COMMISSIONS } from "@/mocks/seed";
import { formatPriceShort } from "@/lib/format";
import { BROKER, failWith, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { Commissions } from "./commissions";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("recharts", (orig) => import("@/test/agent-broker").then((m) => m.rechartsMock(orig)));

const stat = (label: string) => screen.getByText(label, { selector: "p" }).closest("[data-slot='card']")!;
const sum = (k: "total_cents" | "agent_cents" | "brokerage_cents" | "referral_cents") => COMMISSIONS.reduce((s, c) => s + c[k], 0);
const bodyRows = () => screen.getAllByRole("row").slice(1);

describe("<Commissions />", () => {
  it("totals every ledger posting and lists them newest first", async () => {
    renderAs(BROKER, <Commissions />);
    expect(await screen.findByText(`${COMMISSIONS.length} postings`)).toBeInTheDocument();
    expect(stat("Gross commission")).toHaveTextContent(formatPriceShort(sum("total_cents")));
    expect(stat("Paid to agents")).toHaveTextContent(formatPriceShort(sum("agent_cents")));
    expect(stat("Brokerage revenue")).toHaveTextContent(formatPriceShort(sum("brokerage_cents")));
    expect(stat("Referral fees")).toHaveTextContent(formatPriceShort(sum("referral_cents")));
    // Each posting's split adds up to its gross.
    for (const c of COMMISSIONS) expect(c.agent_cents + c.brokerage_cents + c.referral_cents).toBe(c.total_cents);

    const rows = bodyRows();
    expect(rows).toHaveLength(COMMISSIONS.length);
    expect(rows[0]).toHaveTextContent("St Cloud Road Estate"); // Jul 2026, the latest close
    expect(rows[0]).toHaveTextContent("$36,270,000");
    expect(rows[0]).toHaveTextContent("$906,750");
    expect(within(rows[0]!).getByText(COMMISSIONS.find((c) => c.listing.title === "St Cloud Road Estate")!.transaction_id.slice(-12))).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Commission split by month" })).toBeInTheDocument();
  });

  it("filters by closing month through the API", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests({ includeGets: true });
    renderAs(BROKER, <Commissions />);
    await screen.findByText(`${COMMISSIONS.length} postings`);
    await user.click(screen.getByRole("combobox", { name: "Filter by period" }));
    const options = await screen.findAllByRole("option");
    expect(options[0]).toHaveTextContent("All periods");
    expect(options[1]).toHaveTextContent("July 2026"); // newest period first
    await user.click(screen.getByRole("option", { name: "May 2026" }));

    await waitFor(() => expect(screen.getByText("1 postings")).toBeInTheDocument());
    expect(requests.find("GET", "/broker/commissions")?.search ?? "").toBe("");
    expect(requests.sent.some((r) => r.path === "/broker/commissions" && r.search === "?period=2026-05")).toBe(true);
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toHaveTextContent("N Alpine Dr Estate");
    expect(stat("Gross commission")).toHaveTextContent("$624K");
    expect(stat("Referral fees")).toHaveTextContent("$62K");
    expect(bodyRows()[0]).toHaveTextContent("$62,400");
  });

  it("shows an empty state for a period without closings", async () => {
    renderAs(BROKER, <Commissions />, { handlers: [respondWith("/broker/commissions", { period: null, data: [], totals: { gci_cents: 0, agent_cents: 0, brokerage_cents: 0, referral_cents: 0 } })] });
    expect(await screen.findByText("No commissions in this period")).toBeInTheDocument();
  });

  it("shows a retryable error when commissions fail to load", async () => {
    renderAs(BROKER, <Commissions />, { handlers: [failWith("get", "/broker/commissions", 500, "Ledger is rebuilding")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Ledger is rebuilding");
  });
});

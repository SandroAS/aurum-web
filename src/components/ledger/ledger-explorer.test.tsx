import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "@/mocks/db";
import { LEDGER_ACCOUNTS, LEDGER_ENTRIES } from "@/mocks/seed";
import { BROKER, failWith, renderAs, respondWith } from "@/test/agent-broker";
import { LedgerExplorer } from "./ledger-explorer";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));

const account = (name: string) => LEDGER_ACCOUNTS.find((a) => a.name === name)!;
const cash = account("Aurum Estates · cash");
const revenue = account("Aurum Estates · brokerage revenue");
const panel = () => screen.getByText(/^(Cash|Agent payable|Brokerage revenue|Escrow|Commission receivable) · /).closest("[data-slot='card']") as HTMLElement;
const figure = (label: string) => within(panel()).getByText(label).nextSibling as HTMLElement;
const entryRows = () => within(panel()).getAllByRole("row").slice(1);

describe("<LedgerExplorer />", () => {
  it("groups the brokerage's accounts by kind and opens the first one", async () => {
    renderAs(BROKER, <LedgerExplorer />);
    expect(await screen.findByRole("button", { name: /Aurum Estates · cash/ })).toHaveAttribute("aria-pressed", "true");
    // Agent payables for the brokerage's agents are included; the PM company's books are not.
    expect(screen.getByRole("button", { name: /Olivia Laurent · agent payable/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Aurum Residential/ })).not.toBeInTheDocument();
    expect(screen.getByText("Agent payable", { selector: "p" })).toBeInTheDocument();

    expect(await within(panel()).findAllByRole("row")).toHaveLength(1 + LEDGER_ENTRIES.filter((e) => e.account_id === cash.id).length);
    expect(figure("Balance")).toHaveTextContent("$4,218,600");
    expect(within(panel()).getByText(cash.id)).toBeInTheDocument();
    expect(within(panel()).getByText(/entries · end of ledger/)).toBeInTheDocument();
  });

  it("shows credit-normal balances as positive and sums the loaded debits and credits", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <LedgerExplorer />);
    const btn = await screen.findByRole("button", { name: /Aurum Estates · brokerage revenue/ });
    expect(btn).toHaveTextContent("$1,487,250");
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(screen.getByText("Brokerage revenue · Aurum Estates · brokerage revenue")).toBeInTheDocument());
    const rows = LEDGER_ENTRIES.filter((e) => e.account_id === revenue.id);
    await waitFor(() => expect(entryRows()).toHaveLength(rows.length));
    const credits = rows.filter((r) => r.direction === "CREDIT").reduce((s, r) => s + r.amount_cents, 0);
    expect(figure("Credits (loaded)")).toHaveTextContent(new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(credits / 100));
    expect(figure("Debits (loaded)")).toHaveTextContent("$0");
    expect(entryRows()[0]).toHaveTextContent(/Commission —/);
  });

  it("loads older postings page by page", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <LedgerExplorer />, {
      arrange: () => {
        const extra = Array.from({ length: 45 }, (_, i) => ({
          ...LEDGER_ENTRIES.find((e) => e.account_id === cash.id)!,
          id: `extra-${i}`,
          transaction_id: `tx-extra-${String(i).padStart(4, "0")}`,
          memo: `Historic posting ${i}`,
          created_at: new Date(Date.UTC(2024, 0, 1 + i)).toISOString(),
        }));
        db().ledgerEntries.push(...extra);
      },
    });
    const total = LEDGER_ENTRIES.filter((e) => e.account_id === cash.id).length + 45;
    await user.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => expect(entryRows()).toHaveLength(total));
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    expect(within(panel()).getByText(String(total))).toBeInTheDocument();
  });

  it("shows an empty account and an empty ledger", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <LedgerExplorer />);
    await user.click(await screen.findByRole("button", { name: /commission receivable/ }));
    expect(await screen.findByText("No postings yet")).toBeInTheDocument();
  });

  it("says when there are no accounts at all", async () => {
    renderAs(BROKER, <LedgerExplorer eyebrow="Trust accounting" />, { handlers: [respondWith("/ledger/accounts", { data: [], next_cursor: null })] });
    expect(await screen.findByText("No ledger accounts")).toBeInTheDocument();
    expect(screen.getByText("Trust accounting")).toBeInTheDocument();
    expect(screen.getByText("Select an account")).toBeInTheDocument();
  });

  it("shows errors for accounts and for entries independently", async () => {
    renderAs(BROKER, <LedgerExplorer />, { handlers: [failWith("get", "/ledger/accounts/:id/entries", 500, "Entries unavailable")] });
    expect(await within(await waitFor(() => panel())).findByRole("alert")).toHaveTextContent("Entries unavailable");
  });

  it("is restricted to finance roles", async () => {
    renderAs("olivia@aurum.dev", <LedgerExplorer />);
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
  });
});

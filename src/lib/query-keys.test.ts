import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { qk } from "./query-keys";

describe("query key factory", () => {
  it("nests keys so a prefix invalidation reaches every variant", async () => {
    const qc = new QueryClient();
    qc.setQueryData(qk.listings({ city: "Malibu" } as never), 1);
    qc.setQueryData(qk.mapPoints({}), 2);
    qc.setQueryData(qk.listing("carbon-beach"), 3);
    await qc.invalidateQueries({ queryKey: ["listings"] });
    expect(qc.getQueryState(qk.listings({ city: "Malibu" } as never))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(qk.mapPoints({}))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(qk.listing("carbon-beach"))?.isInvalidated).toBe(false);
  });

  it("puts listing insights under the agent's listings so edits refresh them", () => {
    expect(qk.insights("l_1").slice(0, 2)).toEqual(qk.agentListings().slice(0, 2));
  });

  it("uses a stable 'all' bucket when an optional filter is missing", () => {
    expect(qk.agentListings()).toEqual(["agent", "listings", "all"]);
    expect(qk.agentListings("ACTIVE")).toEqual(["agent", "listings", "ACTIVE"]);
    expect(qk.commissions()).toEqual(["broker", "commissions", "all"]);
    expect(qk.webhookDeliveries("FAILED")).toEqual(["integrations", "deliveries", "FAILED"]);
  });

  it("parameterises entity keys by id", () => {
    expect(qk.deal("d_1")).toEqual(["deal", "d_1"]);
    expect(qk.lead("ld_1")).toEqual(["agent", "lead", "ld_1"]);
    expect(qk.comparables("l_1")).toEqual(["listing", "l_1", "comparables"]);
    expect(qk.ledgerEntries("acc")).toEqual(["ledger", "accounts", "acc", "entries"]);
    expect(qk.pmInvoices({ status: "OVERDUE" })).toEqual(["pm", "invoices", { status: "OVERDUE" }]);
    expect(qk.ownerStatements({ property_id: "p", period: "2026-01" })).toEqual(["pm", "owner-statements", { property_id: "p", period: "2026-01" }]);
  });
});

import type { BrokerAgent } from "@/lib/api/types";
import * as seed from "./seed";

/**
 * Mutable in-memory database for the mock API. Lives on globalThis so that
 * the Next dev server's multiple module graphs (RSC, route handlers) share
 * one world, and mutations (moving a lead, countering an offer) persist for
 * the lifetime of the process.
 */
function createDb() {
  const clone = <T,>(v: T): T => structuredClone(v);
  return {
    users: clone(seed.USERS),
    agentProfiles: clone(seed.AGENT_PROFILES),
    listings: clone(seed.LISTINGS),
    favorites: Object.fromEntries(Object.entries(seed.FAVORITES).map(([k, v]) => [k, new Set(v)])) as Record<string, Set<string>>,
    savedSearches: clone(seed.SAVED_SEARCHES),
    showings: clone(seed.SHOWINGS),
    privateAccess: clone(seed.PRIVATE_ACCESS),
    offers: clone(seed.OFFERS),
    deals: clone(seed.DEALS),
    leads: clone(seed.LEADS),
    properties: clone(seed.PROPERTIES),
    leases: clone(seed.LEASES),
    invoices: clone(seed.RENT_INVOICES),
    maintenance: clone(seed.MAINTENANCE),
    ledgerAccounts: clone(seed.LEDGER_ACCOUNTS),
    ledgerEntries: clone(seed.LEDGER_ENTRIES),
    commissions: clone(seed.COMMISSIONS),
    webhookEndpoints: clone(seed.WEBHOOK_ENDPOINTS),
    webhookDeliveries: clone(seed.WEBHOOK_DELIVERIES),
    notifications: clone(seed.NOTIFICATIONS),
    activity: clone(seed.ACTIVITY),
    brokerAgents: seed.AGENT_PROFILES.map((p, i): BrokerAgent => ({
      id: p.user_id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      role: "AGENT",
      created_at: seed.NOW.toISOString(),
      deals_closed: p.deals_closed,
      sales_volume_cents: p.sales_volume_cents,
      title: p.title,
      photo_url: p.photo_url,
      slug: p.slug,
      commission_split_bps: [7000, 6500, 6500][i] ?? 6000,
      active: true,
      active_listings: seed.LISTINGS.filter((l) => l.agent.id === p.user_id && l.status === "ACTIVE").length,
      volume_ytd_cents: [312_400_000_00, 228_900_000_00, 187_300_000_00][i] ?? 0,
      deals_ytd: [14, 11, 9][i] ?? 0,
    })),
    idempotency: new Map<string, unknown>(),
    refreshTokens: new Set<string>(),
  };
}

export type MockDb = ReturnType<typeof createDb>;

const g = globalThis as unknown as { __aurumMockDb?: MockDb };

export function db(): MockDb {
  g.__aurumMockDb ??= createDb();
  return g.__aurumMockDb;
}

/** Reset between tests. */
export function resetDb() {
  g.__aurumMockDb = createDb();
}

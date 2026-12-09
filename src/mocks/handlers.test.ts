import { beforeEach, describe, expect, it } from "vitest";
import { createAurumClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { resetDb } from "./db";
import { bearerFor } from "./handlers";

const API = "http://api.test/api/v1";
const as = (email?: string) => createAurumClient({ baseUrl: API, headers: email ? bearerFor(email) : undefined });

beforeEach(() => resetDb());

describe("mock API honours the contract", () => {
  it("logs in demo users and rejects bad passwords", async () => {
    const anon = as();
    const ok = await anon.raw.POST("/auth/login", { body: { email: "broker@aurum.dev", password: "Aurum!2026" } });
    expect(ok.data?.user.role).toBe("BROKER_ADMIN");
    expect(ok.data?.access_token.split(".")).toHaveLength(3);
    const bad = await anon.raw.POST("/auth/login", { body: { email: "broker@aurum.dev", password: "nope" } });
    expect(bad.response.status).toBe(401);
    expect(bad.error).toMatchObject({ error: { code: "unauthorized" } });
  });

  it("rotates refresh tokens", async () => {
    const anon = as();
    const { data } = await anon.raw.POST("/auth/login", { body: { email: "client@aurum.dev", password: "Aurum!2026" } });
    const first = await anon.raw.POST("/auth/refresh", { body: { refresh_token: data!.refresh_token } });
    expect(first.response.status).toBe(200);
    const replay = await anon.raw.POST("/auth/refresh", { body: { refresh_token: data!.refresh_token } });
    expect(replay.response.status).toBe(401);
  });

  it("filters listings by price (cents), beds and bbox", async () => {
    const res = await as().listings.search({ min_price: 30_000_000_00, min_beds: 6, bbox: "-118.6,33.9,-118.3,34.2" });
    expect(res.data.length).toBeGreaterThan(0);
    for (const l of res.data.filter((x) => !x.teaser)) {
      expect(l.price_cents).toBeGreaterThanOrEqual(30_000_000_00);
      expect(l.beds).toBeGreaterThanOrEqual(6);
      expect(l.address.state).toBe("CA");
    }
  });

  it("returns private exclusives as teasers until access is approved", async () => {
    const all = await as().listings.search({ limit: 100 });
    const pe = all.data.filter((l) => l.visibility === "PRIVATE_EXCLUSIVE");
    expect(pe.length).toBe(3);
    for (const l of pe) {
      expect(l.price_cents).toBeNull();
      expect(l.teaser).toBe(true);
    }
    // client@ has an approved request for the Malibu Colony exclusive
    const client = await as("client@aurum.dev").listings.search({ limit: 100 });
    const unlocked = client.data.filter((l) => l.visibility === "PRIVATE_EXCLUSIVE" && !l.teaser);
    expect(unlocked).toHaveLength(1);
    expect(unlocked[0]!.price_cents).toBeGreaterThan(0);
  });

  it("dedupes offers with the same Idempotency-Key", async () => {
    const client = as("client@aurum.dev");
    const listing = (await client.listings.search({ neighborhood: "Aspen" })).data[0]!;
    const terms = { amount_cents: 40_000_000_00, earnest_money_cents: 1_200_000_00, financing: "CASH" as const, down_payment_pct: 100, contingencies: [], closing_date: "2027-02-01" };
    const a = await client.listings.makeOffer(listing.id, terms, "key-1");
    const b = await client.listings.makeOffer(listing.id, terms, "key-1");
    expect(b.id).toBe(a.id);
    const mine = await client.me.offers();
    expect(mine.data.filter((o) => o.listing.id === listing.id)).toHaveLength(1);
  });

  it("enforces negotiation turns and creates a deal on acceptance", async () => {
    const client = as("client@aurum.dev");
    const marcus = as("marcus@aurum.dev");
    const offer = (await client.me.offers()).data.find((o) => o.status === "COUNTERED")!;
    // the buyer made the last move, so the buyer cannot accept their own terms
    await expect(client.offers.accept(offer.id)).rejects.toMatchObject({ status: 409, code: "invalid_state" });
    const accepted = await marcus.offers.accept(offer.id);
    expect(accepted.status).toBe("ACCEPTED");
    const deals = await client.me.deals();
    expect(deals.data.some((d) => d.offer_id === offer.id && d.status === "OPEN")).toBe(true);
  });

  it("requires a signed NDA before an agent can approve private access", async () => {
    const olivia = as("olivia@aurum.dev");
    const pending = (await olivia.agent.privateAccess("PENDING")).data;
    const unsigned = pending.find((p) => !p.nda_signed)!;
    await expect(olivia.agent.approveAccess(unsigned.id)).rejects.toBeInstanceOf(ApiError);
    const signed = pending.find((p) => p.nda_signed)!;
    expect((await olivia.agent.approveAccess(signed.id)).status).toBe("APPROVED");
  });

  it("generates rent invoices idempotently per lease + period", async () => {
    const pm = as("manager@aurum.dev");
    const first = await pm.pm.generateInvoices("2027-01");
    expect(first.created).toBeGreaterThan(0);
    const again = await pm.pm.generateInvoices("2027-01");
    expect(again.created).toBe(0);
  });

  it("scopes consoles by role", async () => {
    await expect(as("client@aurum.dev").broker.overview()).rejects.toMatchObject({ status: 403 });
    await expect(as().me.favorites()).rejects.toMatchObject({ status: 401 });
    const overview = await as("broker@aurum.dev").broker.overview();
    expect(overview.volume_by_month).toHaveLength(12);
  });

  it("keeps the ledger balanced per transaction", async () => {
    const broker = as("broker@aurum.dev");
    const accounts = (await broker.ledger.accounts()).data;
    const entries = (await Promise.all(accounts.map((a) => broker.ledger.entries(a.id)))).flatMap((r) => r.data);
    const byTx = new Map<string, number>();
    for (const e of entries) byTx.set(e.transaction_id, (byTx.get(e.transaction_id) ?? 0) + (e.direction === "DEBIT" ? e.amount_cents : -e.amount_cents));
    expect(byTx.size).toBeGreaterThan(5);
    for (const sum of byTx.values()) expect(sum).toBe(0);
  });
});

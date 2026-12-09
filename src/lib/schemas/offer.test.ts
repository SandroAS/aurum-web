import { describe, expect, it } from "vitest";
import { fromOfferTerms, offerTermsSchema, toOfferTerms, type OfferFormValues } from "./offer";

const today = new Date("2026-12-02T12:00:00Z");
const valid: OfferFormValues = {
  amount: 20_000_000,
  earnest_money: 600_000,
  financing: "MORTGAGE",
  down_payment_pct: 30,
  contingencies: ["INSPECTION", "APPRAISAL"],
  closing_date: "2027-01-15",
  message: "",
};
const schema = offerTermsSchema({ listPriceDollars: 21_000_000, today });
const issues = (v: Partial<OfferFormValues>) => {
  const r = schema.safeParse({ ...valid, ...v });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
};

describe("offer terms validation", () => {
  it("accepts a well-formed offer", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });
  it("guards against fat-finger amounts", () => {
    expect(issues({ amount: 210_000_000, earnest_money: 6_000_000 }).amount).toMatch(/double the list price/);
    expect(issues({ amount: 50_000 }).amount).toMatch(/start at/);
  });
  it("keeps earnest money between 1% and 20%", () => {
    expect(issues({ earnest_money: 100_000 }).earnest_money).toMatch(/at least 1%/);
    expect(issues({ earnest_money: 5_000_000 }).earnest_money).toMatch(/20%/);
  });
  it("forbids a financing contingency on cash offers", () => {
    expect(issues({ financing: "CASH", contingencies: ["FINANCING"] }).contingencies).toMatch(/Cash offers/);
  });
  it("requires 10% down for jumbo mortgages", () => {
    expect(issues({ down_payment_pct: 5 }).down_payment_pct).toMatch(/10%/);
  });
  it("requires a closing date at least 14 days out", () => {
    expect(issues({ closing_date: "2026-12-10" }).closing_date).toMatch(/14 days/);
  });
});

describe("terms mapping", () => {
  it("converts dollars to cents and forces 100% down for cash", () => {
    expect(toOfferTerms({ ...valid, financing: "CASH", down_payment_pct: 20, contingencies: ["INSPECTION"] })).toEqual({
      amount_cents: 2_000_000_000,
      earnest_money_cents: 60_000_000,
      financing: "CASH",
      down_payment_pct: 100,
      contingencies: ["INSPECTION"],
      closing_date: "2027-01-15",
    });
  });
  it("round-trips", () => {
    expect(fromOfferTerms(toOfferTerms(valid))).toEqual(valid);
  });
});

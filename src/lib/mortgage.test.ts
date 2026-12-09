import { describe, expect, it } from "vitest";
import { calculateMortgage, monthlyPayment } from "./mortgage";

describe("monthlyPayment", () => {
  it("matches the standard amortization formula", () => {
    // $1,000,000 at 6% for 30 years ≈ $5,995.51
    expect(monthlyPayment(1_000_000, 6, 30)).toBeCloseTo(5995.51, 1);
  });
  it("handles a 0% rate", () => {
    expect(monthlyPayment(360_000, 0, 30)).toBe(1000);
  });
  it("returns 0 for no loan", () => {
    expect(monthlyPayment(0, 6, 30)).toBe(0);
  });
});

describe("calculateMortgage", () => {
  it("breaks down a jumbo purchase", () => {
    const r = calculateMortgage({ price: 10_000_000, downPaymentPct: 30, ratePct: 6.5, termYears: 30, taxYearly: 118_000, hoaMonthly: 0, insuranceYearly: 24_000 });
    expect(r.downPayment).toBe(3_000_000);
    expect(r.loanAmount).toBe(7_000_000);
    expect(r.principalAndInterest).toBeCloseTo(44_244.36, 0);
    expect(r.tax).toBeCloseTo(9833.33, 1);
    expect(r.insurance).toBe(2000);
    expect(r.totalMonthly).toBeCloseTo(r.principalAndInterest + r.tax + r.insurance, 6);
    expect(r.totalInterest).toBeGreaterThan(8_900_000);
  });
  it("clamps the down payment and treats 100% down as all cash", () => {
    const r = calculateMortgage({ price: 2_000_000, downPaymentPct: 140, ratePct: 7, termYears: 30 });
    expect(r.loanAmount).toBe(0);
    expect(r.principalAndInterest).toBe(0);
  });
});

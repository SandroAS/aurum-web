import { describe, expect, it } from "vitest";
import { baths, formatBps, formatMoney, formatPercent, formatPeriod, formatPriceShort, formatSqft } from "./format";

describe("money formatting (integer cents)", () => {
  it("formats whole dollars without decimals", () => {
    expect(formatMoney(3_850_000_000)).toBe("$38,500,000");
    expect(formatMoney(0)).toBe("$0");
  });
  it("can show cents", () => {
    expect(formatMoney(1_234_56, { cents: true })).toBe("$1,234.56");
  });
  it("renders a dash for missing values", () => {
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney(undefined)).toBe("—");
  });
  it("compacts prices for pills and cards", () => {
    expect(formatPriceShort(3_850_000_000)).toBe("$38.5M");
    expect(formatPriceShort(5_200_000_000)).toBe("$52M");
    expect(formatPriceShort(1_240_000_000_00)).toBe("$1.24B");
    expect(formatPriceShort(12_500_000)).toBe("$125K");
    expect(formatPriceShort(950_000)).toBe("$9,500");
    expect(formatPriceShort(14_000_000)).toBe("$140K");
    expect(formatPriceShort(100_000_000_00)).toBe("$100M");
    expect(formatPriceShort(null)).toBe("Price on request");
  });
  it("formats negative ledger balances", () => {
    expect(formatMoney(-31_240_000)).toBe("-$312,400");
  });
});

describe("misc formatting", () => {
  it("formats sqft, percent, bps and periods", () => {
    expect(formatSqft(14200)).toBe("14,200 sq ft");
    expect(formatPercent(0.184)).toBe("18.4%");
    expect(formatPercent(0.5)).toBe("50%");
    expect(formatBps(7000)).toBe("70%");
    expect(formatBps(250)).toBe("2.5%");
    expect(formatPeriod("2026-11")).toBe("Nov 2026");
  });
  it("adds half baths", () => {
    expect(baths(5, 1)).toBe("5.5 baths");
    expect(baths(1)).toBe("1 bath");
  });
});

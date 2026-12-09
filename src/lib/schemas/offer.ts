import { z } from "zod";
import type { OfferTerms } from "@/lib/api/types";

export const CONTINGENCIES = ["INSPECTION", "APPRAISAL", "FINANCING", "SALE_OF_HOME"] as const;
export const CONTINGENCY_LABEL: Record<(typeof CONTINGENCIES)[number], string> = {
  INSPECTION: "Inspection",
  APPRAISAL: "Appraisal",
  FINANCING: "Financing",
  SALE_OF_HOME: "Sale of current home",
};

/**
 * Offer terms as entered in the UI (dollars). Business rules:
 * - amount ≥ $100,000 and ≤ 2× list price (guards against fat-finger zeros)
 * - earnest money between 1% and 20% of the offer
 * - cash offers have no financing contingency and 100% down
 * - mortgage offers need ≥ 10% down
 * - closing date at least 14 days out
 */
export function offerTermsSchema(opts: { listPriceDollars?: number | null; today?: Date } = {}) {
  const today = opts.today ?? new Date();
  const minClose = new Date(today.getTime() + 14 * 86400_000).toISOString().slice(0, 10);
  return z
    .object({
      amount: z.number({ invalid_type_error: "Enter an amount" }).min(100_000, "Offers start at $100,000"),
      earnest_money: z.number({ invalid_type_error: "Enter an amount" }).min(0),
      financing: z.enum(["CASH", "MORTGAGE"]),
      down_payment_pct: z.number({ invalid_type_error: "Enter a percentage" }).min(0).max(100),
      contingencies: z.array(z.enum(CONTINGENCIES)),
      closing_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a closing date"),
      message: z.string().max(1000, "Keep your note under 1,000 characters").optional(),
    })
    .superRefine((v, ctx) => {
      if (opts.listPriceDollars && v.amount > opts.listPriceDollars * 2) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: "That's more than double the list price — check the zeros" });
      }
      if (v.earnest_money < v.amount * 0.01) ctx.addIssue({ code: "custom", path: ["earnest_money"], message: "Earnest money is usually at least 1% of the offer" });
      if (v.earnest_money > v.amount * 0.2) ctx.addIssue({ code: "custom", path: ["earnest_money"], message: "Earnest money can't exceed 20% of the offer" });
      if (v.financing === "CASH" && v.contingencies.includes("FINANCING")) {
        ctx.addIssue({ code: "custom", path: ["contingencies"], message: "Cash offers can't include a financing contingency" });
      }
      if (v.financing === "MORTGAGE" && v.down_payment_pct < 10) ctx.addIssue({ code: "custom", path: ["down_payment_pct"], message: "Jumbo loans require at least 10% down" });
      if (v.closing_date < minClose) ctx.addIssue({ code: "custom", path: ["closing_date"], message: "Closing must be at least 14 days out" });
    });
}

export type OfferFormValues = z.infer<ReturnType<typeof offerTermsSchema>>;

export function toOfferTerms(v: OfferFormValues): OfferTerms {
  return {
    amount_cents: Math.round(v.amount * 100),
    earnest_money_cents: Math.round(v.earnest_money * 100),
    financing: v.financing,
    down_payment_pct: v.financing === "CASH" ? 100 : v.down_payment_pct,
    contingencies: v.contingencies,
    closing_date: v.closing_date,
  };
}

export function fromOfferTerms(t: OfferTerms): OfferFormValues {
  return {
    amount: t.amount_cents / 100,
    earnest_money: t.earnest_money_cents / 100,
    financing: t.financing,
    down_payment_pct: t.down_payment_pct,
    contingencies: t.contingencies,
    closing_date: t.closing_date,
    message: "",
  };
}

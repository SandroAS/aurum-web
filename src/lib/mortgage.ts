export interface MortgageInput {
  /** home price in dollars */
  price: number;
  /** down payment as a percentage 0–100 */
  downPaymentPct: number;
  /** annual interest rate as a percentage, e.g. 6.5 */
  ratePct: number;
  termYears: number;
  /** yearly property tax in dollars */
  taxYearly?: number;
  /** monthly HOA in dollars */
  hoaMonthly?: number;
  /** yearly homeowner's insurance in dollars */
  insuranceYearly?: number;
}

export interface MortgageBreakdown {
  loanAmount: number;
  downPayment: number;
  principalAndInterest: number;
  tax: number;
  hoa: number;
  insurance: number;
  totalMonthly: number;
  totalInterest: number;
}

/** Standard amortized payment: P·r / (1 − (1+r)^−n). Handles 0% rates. */
export function monthlyPayment(principal: number, annualRatePct: number, termYears: number) {
  const n = Math.round(termYears * 12);
  if (principal <= 0 || n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export function calculateMortgage(input: MortgageInput): MortgageBreakdown {
  const pct = Math.min(100, Math.max(0, input.downPaymentPct));
  const downPayment = (input.price * pct) / 100;
  const loanAmount = Math.max(0, input.price - downPayment);
  const pi = monthlyPayment(loanAmount, input.ratePct, input.termYears);
  const tax = (input.taxYearly ?? 0) / 12;
  const hoa = input.hoaMonthly ?? 0;
  const insurance = (input.insuranceYearly ?? input.price * 0.0035) / 12;
  return {
    loanAmount,
    downPayment,
    principalAndInterest: pi,
    tax,
    hoa,
    insurance,
    totalMonthly: pi + tax + hoa + insurance,
    totalInterest: Math.max(0, pi * input.termYears * 12 - loanAmount),
  };
}

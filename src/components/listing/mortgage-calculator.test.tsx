import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatMoney } from "@/lib/format";
import { calculateMortgage } from "@/lib/mortgage";
import { MortgageCalculator } from "./mortgage-calculator";

const monthly = (o: Partial<Parameters<typeof calculateMortgage>[0]>) =>
  formatMoney(Math.round(calculateMortgage({ price: 10_000_000, downPaymentPct: 30, ratePct: 6.25, termYears: 30, taxYearly: 118_000, hoaMonthly: 0, ...o }).totalMonthly * 100));

describe("<MortgageCalculator />", () => {
  const setup = () => render(<MortgageCalculator priceCents={10_000_000_00} taxCentsYearly={118_000_00} hoaCentsMonthly={null} />);

  it("starts at 30% down on a 30-year term", () => {
    setup();
    expect(screen.getByText("30% · $3,000,000")).toBeInTheDocument();
    expect(screen.getByText("$7,000,000")).toBeInTheDocument();
    expect(screen.getByText(monthly({}))).toBeInTheDocument();
    expect(screen.queryByText("HOA")).not.toBeInTheDocument(); // zero parts are hidden
  });

  it("recalculates when the down payment slider moves with the keyboard", async () => {
    setup();
    const [down] = screen.getAllByRole("slider");
    down!.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByText("35% · $3,500,000")).toBeInTheDocument();
    expect(screen.getByText("$6,500,000")).toBeInTheDocument();
    expect(screen.getByText(monthly({ downPaymentPct: 35 }))).toBeInTheDocument();
  });

  it("switches the loan term", async () => {
    setup();
    await userEvent.click(screen.getByRole("radio", { name: "15 yr" }));
    expect(screen.getByText(monthly({ termYears: 15 }))).toBeInTheDocument();
  });
});

import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { offerTermsSchema, type OfferFormValues } from "@/lib/schemas/offer";
import { OfferTermsFields } from "./offer-terms-fields";

function Harness({ onValid }: { onValid: (v: OfferFormValues) => void }) {
  const form = useForm<OfferFormValues>({
    resolver: zodResolver(offerTermsSchema({ listPriceDollars: 10_000_000, today: new Date("2026-12-02") })),
    defaultValues: { amount: 9_500_000, earnest_money: 50_000, financing: "MORTGAGE", down_payment_pct: 25, contingencies: ["FINANCING"], closing_date: "2027-02-01", message: "" },
  });
  return (
    <form onSubmit={form.handleSubmit(onValid)} noValidate>
      <OfferTermsFields form={form} listPriceCents={1_000_000_000} />
      <button type="submit">Submit</button>
    </form>
  );
}

describe("<OfferTermsFields />", () => {
  it("shows validation errors and blocks submit", async () => {
    const onValid = vi.fn();
    render(<Harness onValid={onValid} />);
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByText(/at least 1% of the offer/)).toBeInTheDocument();
    expect(onValid).not.toHaveBeenCalled();
  });

  it("shows % of list price as the user types", async () => {
    render(<Harness onValid={vi.fn()} />);
    expect(screen.getByText("95.0% of list price")).toBeInTheDocument();
    const amount = screen.getByLabelText("Offer price (USD)");
    await userEvent.clear(amount);
    await userEvent.type(amount, "10500000");
    expect(screen.getByText("105.0% of list price")).toBeInTheDocument();
  });

  it("switching to cash drops the financing contingency and submits clean terms", async () => {
    const onValid = vi.fn();
    render(<Harness onValid={onValid} />);
    await userEvent.click(screen.getByLabelText(/All cash/));
    expect(screen.queryByLabelText("Down payment (%)")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Financing" })).toBeDisabled();
    const earnest = screen.getByLabelText("Earnest money (USD)");
    await userEvent.clear(earnest);
    await userEvent.type(earnest, "285000");
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(onValid).toHaveBeenCalledTimes(1));
    expect(onValid.mock.calls[0]![0]).toMatchObject({ financing: "CASH", down_payment_pct: 100, contingencies: [], earnest_money: 285_000 });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/errors";
import { PaymentStep, type PaymentStepProps } from "./payment-step";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Stripe Elements is a cross-origin iframe; stand in for it and drive confirmPayment directly.
const stripe = vi.hoisted(() => ({ pk: "", confirmPayment: vi.fn() }));
vi.mock("@/lib/env", () => ({
  get STRIPE_PK() {
    return stripe.pk;
  },
}));
vi.mock("@stripe/stripe-js", () => ({ loadStripe: vi.fn(async () => ({})) }));
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children, options }: { children: React.ReactNode; options: { clientSecret: string } }) => (
    <div data-testid="stripe-elements" data-client-secret={options.clientSecret}>
      {children}
    </div>
  ),
  PaymentElement: () => <div data-testid="payment-element" />,
  useStripe: () => ({ confirmPayment: stripe.confirmPayment }),
  useElements: () => ({}),
}));

function renderStep(props: Partial<PaymentStepProps> = {}) {
  const start = vi.fn<PaymentStepProps["start"]>(async () => ({ payment_intent_id: "pi_123", payment_intent_client_secret: "pi_123_secret_abc", status: "PROCESSING" }));
  const onStarted = vi.fn();
  const ui = (p: Partial<PaymentStepProps>): ReactElement => <PaymentStep amountCents={612_000_00} title="Wire to escrow" description="Due Dec 3" status="PENDING" start={start} onStarted={onStarted} {...props} {...p} />;
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const view = render(<QueryClientProvider client={client}>{ui({})}</QueryClientProvider>);
  return { start, onStarted, rerender: (p: Partial<PaymentStepProps>) => view.rerender(<QueryClientProvider client={client}>{ui(p)}</QueryClientProvider>) };
}

describe("<PaymentStep /> (mock payments)", () => {
  beforeEach(() => {
    stripe.pk = "";
    vi.clearAllMocks();
  });

  it("offers ACH or card in test mode", async () => {
    renderStep();
    expect(screen.getByText("Wire to escrow")).toBeInTheDocument();
    expect(screen.getByText("$612,000")).toBeInTheDocument();
    expect(screen.getByText("Test mode")).toBeInTheDocument();
    const ach = screen.getByRole("radio", { name: /Bank transfer \(ACH\)/ });
    const card = screen.getByRole("radio", { name: /Card/ });
    expect(ach).toHaveAttribute("aria-checked", "true");
    await userEvent.click(card);
    expect(card).toHaveAttribute("aria-checked", "true");
    expect(ach).toHaveAttribute("aria-checked", "false");
  });

  it("starts the payment once with a per-attempt idempotency key and shows it processing", async () => {
    const { start, onStarted, rerender } = renderStep();
    await userEvent.click(screen.getByRole("button", { name: "Pay $612,000" }));
    expect(await screen.findByText("Processing $612,000")).toBeInTheDocument();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0]![0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(onStarted).toHaveBeenCalledWith({ payment_intent_id: "pi_123", payment_intent_client_secret: "pi_123_secret_abc", status: "PROCESSING" });
    expect(toast.success).toHaveBeenCalledWith("Payment submitted — settling with the bank");

    rerender({ status: "HELD" }); // parent polled the settled status
    expect(screen.getByRole("status")).toHaveTextContent("Payment received$612,000 has been confirmed.");
  });

  it("retries a failed attempt with a fresh idempotency key", async () => {
    const { start } = renderStep();
    start.mockRejectedValueOnce(new ApiError(402, { error: { code: "payment_error", message: "Insufficient funds" } }));
    await userEvent.click(screen.getByRole("button", { name: "Pay $612,000" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Insufficient funds"));

    await userEvent.click(screen.getByRole("button", { name: "Pay $612,000" }));
    await screen.findByText("Processing $612,000");
    const [first, second] = start.mock.calls.map((c) => c[0]);
    expect(second).not.toBe(first);
  });

  it("renders the settled state straight away for paid items", () => {
    renderStep({ status: "PAID", doneStatuses: ["PAID"] });
    expect(screen.getByText("Payment received")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("<PaymentStep /> (Stripe Elements)", () => {
  beforeEach(() => {
    stripe.pk = "pk_test_123";
    vi.clearAllMocks();
  });

  it("confirms the API's client secret with Stripe", async () => {
    stripe.confirmPayment.mockResolvedValueOnce({ error: { message: "Your card was declined." } }).mockResolvedValueOnce({ paymentIntent: { status: "processing" } });
    renderStep();
    expect(screen.queryByText("Test mode")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));

    expect(await screen.findByTestId("stripe-elements")).toHaveAttribute("data-client-secret", "pi_123_secret_abc");
    expect(toast.success).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Pay $612,000" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your card was declined.");
    expect(stripe.confirmPayment).toHaveBeenCalledWith(expect.objectContaining({ redirect: "if_required", confirmParams: { return_url: window.location.href } }));

    await userEvent.click(screen.getByRole("button", { name: "Pay $612,000" }));
    expect(await screen.findByText("Confirming with your bank…")).toBeInTheDocument();
  });
});

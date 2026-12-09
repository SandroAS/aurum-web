"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useMutation } from "@tanstack/react-query";
import { BadgeCheckIcon, CreditCardIcon, LandmarkIcon, Loader2Icon, LockIcon, ShieldCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { errorMessage } from "@/lib/api/errors";
import type { PaymentIntentResponse } from "@/lib/api/types";
import { STRIPE_PK } from "@/lib/env";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

let stripePromise: Promise<Stripe | null> | null = null;
/** Stripe.js is only fetched when a publishable key is configured and a payment actually starts. */
function getStripe() {
  stripePromise ??= import("@stripe/stripe-js").then((m) => m.loadStripe(STRIPE_PK));
  return stripePromise;
}

export interface PaymentStepProps {
  amountCents: number;
  title: string;
  description?: string;
  /** Current server-side status (polled by the parent). */
  status: string;
  /** Statuses that mean the money has landed. */
  doneStatuses?: string[];
  /** Kicks off the payment; receives a per-attempt Idempotency-Key. */
  start: (idempotencyKey: string) => Promise<PaymentIntentResponse>;
  onStarted?: (res: PaymentIntentResponse) => void;
  method?: "ach" | "card";
}

/**
 * Payment step for earnest money and rent.
 * - With NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: Stripe Elements confirms the API's client_secret.
 * - Without it (default, PAYMENTS_MODE=mock on the API): a mock step whose payment settles
 *   via the API's fake webhook; the parent polls and passes the new status in.
 */
export function PaymentStep({ amountCents, title, description, status, doneStatuses = ["HELD", "PAID", "RELEASED"], start, onStarted, method = "ach" }: PaymentStepProps) {
  // One idempotency key per attempt: double clicks / retries of the same attempt are deduped by the API.
  const keyRef = useRef<string>(crypto.randomUUID());
  const [secret, setSecret] = useState<string | null>(null);
  const [selected, setSelected] = useState<"ach" | "card">(method);
  const done = doneStatuses.includes(status);
  const processing = status === "PROCESSING";

  const m = useMutation({
    mutationFn: () => start(keyRef.current),
    onSuccess: (res) => {
      onStarted?.(res);
      if (STRIPE_PK && res.payment_intent_client_secret) setSecret(res.payment_intent_client_secret);
      else toast.success("Payment submitted — settling with the bank");
    },
    onError: (e) => {
      keyRef.current = crypto.randomUUID(); // a failed attempt gets a fresh key
      toast.error(errorMessage(e));
    },
  });

  if (done) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4" role="status">
        <BadgeCheckIcon className="size-6 text-success" aria-hidden />
        <div>
          <p className="font-medium">Payment received</p>
          <p className="text-sm text-muted-foreground">{formatMoney(amountCents)} has been confirmed.</p>
        </div>
      </div>
    );
  }

  if (processing || (m.isSuccess && !secret)) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4" role="status" aria-live="polite">
        <Loader2Icon className="size-5 animate-spin text-warning" aria-hidden />
        <div>
          <p className="font-medium">Processing {formatMoney(amountCents)}</p>
          <p className="text-sm text-muted-foreground">Waiting for the payment processor to confirm. This page updates automatically.</p>
        </div>
      </div>
    );
  }

  if (secret) {
    return (
      <Elements stripe={getStripe()} options={{ clientSecret: secret, appearance: { theme: "stripe", variables: { colorPrimary: "#a8864f", borderRadius: "8px" } } }}>
        <StripeConfirm amountCents={amountCents} />
      </Elements>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{title}</p>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        <p className="tabular font-serif text-2xl">{formatMoney(amountCents)}</p>
      </div>

      {!STRIPE_PK ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
            {(
              [
                { id: "ach", icon: LandmarkIcon, label: "Bank transfer (ACH)", sub: "Chase •••• 4821 · no fee" },
                { id: "card", icon: CreditCardIcon, label: "Card", sub: "Amex •••• 1005 · 2.9% fee" },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={selected === o.id}
                onClick={() => setSelected(o.id)}
                className={cn(
                  "flex items-center gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  selected === o.id ? "border-gold bg-gold-soft/40" : "hover:bg-accent",
                )}
              >
                <o.icon className="size-5 text-gold-strong" aria-hidden />
                <span>
                  <span className="block text-sm font-medium">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">{o.sub}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-md border border-dashed bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <Badge variant="gold">Test mode</Badge>
            No real money moves — the API settles this payment through a simulated webhook.
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">You&apos;ll enter payment details securely with Stripe on the next step.</p>
      )}

      <Button className="w-full" size="lg" variant="gold" onClick={() => m.mutate()} disabled={m.isPending}>
        {m.isPending ? <Loader2Icon className="animate-spin" /> : <LockIcon />}
        {STRIPE_PK ? "Continue to secure payment" : `Pay ${formatMoney(amountCents)}`}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheckIcon className="size-3.5" aria-hidden /> Funds are held by a licensed escrow partner. Idempotent — safe to retry.
      </p>
    </div>
  );
}

function StripeConfirm({ amountCents }: { amountCents: number }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const returnUrl = useMemo(() => (typeof window === "undefined" ? "" : window.location.href), []);
  useEffect(() => setError(null), [ok]);

  if (ok) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4" role="status">
        <Loader2Icon className="size-5 animate-spin" aria-hidden /> Confirming with your bank…
      </div>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!stripe || !elements) return;
        setBusy(true);
        const res = await stripe.confirmPayment({ elements, redirect: "if_required", confirmParams: { return_url: returnUrl } });
        setBusy(false);
        if (res.error) setError(res.error.message ?? "Payment failed");
        else setOk(true);
      }}
    >
      <PaymentElement />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" size="lg" variant="gold" disabled={!stripe || busy}>
        {busy ? <Loader2Icon className="animate-spin" /> : <LockIcon />} Pay {formatMoney(amountCents)}
      </Button>
    </form>
  );
}

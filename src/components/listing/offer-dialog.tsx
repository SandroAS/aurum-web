"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, Loader2Icon, PartyPopperIcon } from "lucide-react";
import { toast } from "sonner";
import { OfferTermsFields } from "@/components/offers/offer-terms-fields";
import { TermsSummary } from "@/components/offers/offer-thread";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Listing } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { offerTermsSchema, toOfferTerms, type OfferFormValues } from "@/lib/schemas/offer";
import { cn } from "@/lib/utils";
import { useRequireClient } from "./use-require-client";

const STEPS = [
  { key: "price", label: "Price", fields: ["amount", "earnest_money"] },
  { key: "financing", label: "Financing", fields: ["financing", "down_payment_pct"] },
  { key: "terms", label: "Terms", fields: ["contingencies", "closing_date", "message"] },
  { key: "review", label: "Review", fields: [] },
] as const;

function defaults(listing: Listing): OfferFormValues {
  const list = (listing.price_cents ?? 0) / 100;
  const amount = Math.round(list / 10_000) * 10_000;
  return {
    amount,
    earnest_money: Math.round((amount * 0.03) / 1000) * 1000,
    financing: "MORTGAGE",
    down_payment_pct: 30,
    contingencies: ["INSPECTION", "APPRAISAL", "FINANCING"],
    closing_date: new Date(Date.now() + 45 * 86400_000).toISOString().slice(0, 10),
    message: "",
  };
}

/** Multi-step "Make an offer" flow. One Idempotency-Key per dialog session makes retries safe. */
export function OfferDialog({ listing, trigger }: { listing: Listing; trigger: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const idemKey = useRef<string>("");
  const { ensure } = useRequireClient();
  const qc = useQueryClient();
  const form = useForm<OfferFormValues>({
    resolver: zodResolver(offerTermsSchema({ listPriceDollars: listing.price_cents ? listing.price_cents / 100 : null })),
    defaultValues: defaults(listing),
    mode: "onTouched",
  });

  const m = useMutation({
    mutationFn: (v: OfferFormValues) => api.listings.makeOffer(listing.id, { ...toOfferTerms(v), message: v.message || undefined }, idemKey.current),
    onSuccess: () => {
      setDone(true);
      toast.success("Offer submitted", { description: `${listing.agent.name} has been notified.` });
      void qc.invalidateQueries({ queryKey: qk.myOffers });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const next = async () => {
    const fields = STEPS[step]!.fields as unknown as (keyof OfferFormValues)[];
    const ok = fields.length ? await form.trigger(fields) : true;
    if (ok) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const values = form.watch();
  const current = STEPS[step]!;

  return (
    <>
      {trigger(() => {
        if (!ensure("make an offer")) return;
        idemKey.current = crypto.randomUUID();
        form.reset(defaults(listing));
        setStep(0);
        setDone(false);
        setOpen(true);
      })}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          {done ? (
            <div className="py-6 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-gold-soft text-gold-strong">
                <PartyPopperIcon className="size-6" />
              </span>
              <DialogTitle className="mt-5">Your offer is in</DialogTitle>
              <DialogDescription className="mx-auto mt-2 max-w-sm">
                {formatMoney(Math.round(values.amount * 100))} on {listing.title}. Track the negotiation — counters, acceptance and escrow — from your portal.
              </DialogDescription>
              <div className="mt-6 flex justify-center gap-2">
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Close
                </Button>
                <Button asChild>
                  <Link href="/account/offers">View my offers</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Make an offer</DialogTitle>
                <DialogDescription>
                  {listing.title} · listed at {formatMoney(listing.price_cents)}
                </DialogDescription>
              </DialogHeader>
              <ol className="flex items-center gap-2" aria-label="Offer steps">
                {STEPS.map((s, i) => (
                  <li key={s.key} className="flex flex-1 items-center gap-2" aria-current={i === step ? "step" : undefined}>
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full border text-[0.7rem] font-semibold",
                        i < step && "border-gold bg-gold text-ink",
                        i === step && "border-foreground bg-foreground text-background",
                        i > step && "text-muted-foreground",
                      )}
                    >
                      {i < step ? <CheckIcon className="size-3.5" /> : i + 1}
                    </span>
                    <span className={cn("hidden text-xs sm:inline", i === step ? "font-medium" : "text-muted-foreground")}>{s.label}</span>
                    {i < STEPS.length - 1 ? <span className="h-px flex-1 bg-border" /> : null}
                  </li>
                ))}
              </ol>
              <form
                noValidate
                onSubmit={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && current.key !== "review" && (e.target as HTMLElement).tagName === "INPUT") {
                    e.preventDefault();
                    void next();
                  }
                }}
                className="space-y-6"
              >
                <div className="min-h-[260px]">
                  {current.key === "review" ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border bg-secondary/40 p-5">
                        <TermsSummary terms={toOfferTerms(values)} />
                        {values.message ? <blockquote className="mt-4 border-l-2 border-gold pl-3 text-sm italic text-muted-foreground">“{values.message}”</blockquote> : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Submitting sends a binding-intent offer to {listing.agent.name}. Offers expire after 72 hours unless countered. Earnest money is collected only after acceptance.
                      </p>
                    </div>
                  ) : (
                    <OfferTermsFields form={form} sections={current.key === "terms" ? ["terms", "message"] : [current.key]} listPriceCents={listing.price_cents} />
                  )}
                </div>
                <DialogFooter>
                  {step > 0 ? (
                    <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)}>
                      Back
                    </Button>
                  ) : null}
                  {current.key === "review" ? (
                    <Button key="submit" type="button" variant="gold" disabled={m.isPending} onClick={() => void form.handleSubmit((v) => m.mutate(v))()}>
                      {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
                      Submit offer
                    </Button>
                  ) : (
                    <Button key="continue" type="button" onClick={() => void next()}>
                      Continue
                    </Button>
                  )}
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

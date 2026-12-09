"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, RepeatIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Offer } from "@/lib/api/types";
import { fromOfferTerms, offerTermsSchema, toOfferTerms, type OfferFormValues } from "@/lib/schemas/offer";
import { OfferTermsFields } from "./offer-terms-fields";

export function CounterOfferDialog({ offer, invalidate, trigger }: { offer: Offer; invalidate: ReadonlyArray<readonly unknown[]>; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const form = useForm<OfferFormValues>({
    resolver: zodResolver(offerTermsSchema({ listPriceDollars: offer.listing.price_cents ? offer.listing.price_cents / 100 : null })),
    defaultValues: fromOfferTerms(offer.current),
  });
  const m = useMutation({
    mutationFn: (v: OfferFormValues) => api.offers.counter(offer.id, toOfferTerms(v), v.message || undefined),
    onSuccess: async () => {
      toast.success("Counter-offer sent");
      setOpen(false);
      await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: k })));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) form.reset(fromOfferTerms(offer.current));
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline">
            <RepeatIcon /> Counter
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Counter-offer</DialogTitle>
          <DialogDescription>
            {offer.listing.title} — adjust the terms below. The other party has until the new expiry to respond.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-6" noValidate>
          <OfferTermsFields form={form} listPriceCents={offer.listing.price_cents} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={m.isPending}>
              {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
              Send counter
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

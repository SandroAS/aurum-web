"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, ClockIcon, HandshakeIcon, Loader2Icon, RepeatIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { CounterOfferDialog } from "@/components/offers/counter-offer-dialog";
import { OfferThread, TermsSummary } from "@/components/offers/offer-thread";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Offer } from "@/lib/api/types";
import { formatDate, formatMoney, formatPercent } from "@/lib/format";
import { OFFER_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ListingThumb, ListSkeleton } from "./bits";
import { useCountdown } from "./use-countdown";

const OPEN = ["SUBMITTED", "COUNTERED"];

function OfferDetail({ offer }: { offer: Offer }) {
  const qc = useQueryClient();
  const router = useRouter();
  const countdown = useCountdown(OPEN.includes(offer.status) ? offer.expires_at : null);
  const lastBy = offer.history.at(-1)?.by;
  const open = OPEN.includes(offer.status);
  const yourMove = open && lastBy === "AGENT";
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: qk.myOffers }), qc.invalidateQueries({ queryKey: qk.myDeals })]);

  const accept = useMutation({
    mutationFn: () => api.offers.accept(offer.id),
    onSuccess: async (o) => {
      await refresh();
      toast.success("Offer accepted — you're under contract!", {
        description: "Your escrow tracker is ready.",
        action: o.deal_id ? { label: "Open deal", onClick: () => router.push(`/account/deals/${o.deal_id}`) } : undefined,
      });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const withdraw = useMutation({
    mutationFn: () => api.offers.withdraw(offer.id),
    onSuccess: async () => {
      await refresh();
      toast.success("Offer withdrawn");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const list = offer.listing.price_cents;

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 border-b bg-muted/30 p-5 sm:flex-row sm:items-center sm:justify-between">
          <ListingThumb listing={offer.listing} size="lg" />
          <div className="flex items-center gap-2">
            <StatusBadge map={OFFER_STATUS} value={offer.status} />
            {countdown ? (
              <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs", countdown.urgent && "border-destructive/40 text-destructive")}>
                <ClockIcon className="size-3" aria-hidden /> {countdown.expired ? "Expired" : `Expires in ${countdown.label}`}
              </span>
            ) : null}
          </div>
        </div>
        <CardContent className="space-y-5 p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Current terms · v{offer.history.length}</p>
              <p className="tabular mt-2 font-serif text-4xl">{formatMoney(offer.current.amount_cents)}</p>
              {list ? (
                <p className="text-sm text-muted-foreground">
                  {formatPercent(offer.current.amount_cents / list)} of list ({formatMoney(list)})
                </p>
              ) : null}
            </div>
            {open ? (
              <div className="flex flex-wrap gap-2">
                {yourMove ? (
                  <Button onClick={() => accept.mutate()} disabled={accept.isPending} variant="gold">
                    {accept.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Accept terms
                  </Button>
                ) : null}
                {yourMove ? (
                  <CounterOfferDialog
                    offer={offer}
                    invalidate={[qk.myOffers]}
                    trigger={
                      <Button variant="outline">
                        <RepeatIcon /> Counter
                      </Button>
                    }
                  />
                ) : null}
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="ghost">
                      <Undo2Icon /> Withdraw
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Withdraw this offer?</DialogTitle>
                      <DialogDescription>
                        The sellers will be notified and the offer on {offer.listing.title} can no longer be accepted. You can submit a new offer later.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogClose asChild>
                        <Button variant="ghost">Keep offer</Button>
                      </DialogClose>
                      <DialogClose asChild>
                        <Button variant="destructive" onClick={() => withdraw.mutate()}>
                          Withdraw offer
                        </Button>
                      </DialogClose>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            ) : offer.status === "ACCEPTED" && offer.deal_id ? (
              <Button asChild>
                <Link href={`/account/deals/${offer.deal_id}`}>Open escrow tracker</Link>
              </Button>
            ) : null}
          </div>
          {open ? (
            <p className={cn("rounded-lg px-3 py-2 text-sm", yourMove ? "bg-gold-soft/60" : "bg-muted/60 text-muted-foreground")}>
              {yourMove
                ? `${offer.agent.name} countered on behalf of the sellers. Accept, counter, or withdraw before the offer expires.`
                : "Your terms are with the sellers. We'll notify you the moment they respond."}
            </p>
          ) : null}
          <TermsSummary terms={offer.current} />
        </CardContent>
      </Card>

      <section aria-labelledby="thread-h">
        <h2 id="thread-h" className="mb-4 font-serif text-2xl">
          Negotiation
        </h2>
        <OfferThread offer={offer} perspective="BUYER" />
      </section>
    </div>
  );
}

export function OffersView() {
  const q = useQuery({ queryKey: qk.myOffers, queryFn: () => api.me.offers() });
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const offers = [...(q.data?.data ?? [])].sort((a, b) => Number(OPEN.includes(b.status)) - Number(OPEN.includes(a.status)) || b.created_at.localeCompare(a.created_at));
  const selectedId = params.get("offer");
  const selected = offers.find((o) => o.id === selectedId) ?? offers.find((o) => OPEN.includes(o.status)) ?? offers[0];

  return (
    <div data-testid="offers-page">
      <PageHeader eyebrow="Buying" title="Offers" description="Every version of every offer, side by side — negotiate without the email chains." />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <ListSkeleton /> : null}
      {q.data && offers.length === 0 ? (
        <EmptyState
          icon={HandshakeIcon}
          title="No offers yet"
          description="When you find the one, use “Make an offer” on the listing page — your advisor is notified instantly."
          action={
            <Button asChild>
              <Link href="/search">Browse homes</Link>
            </Button>
          }
        />
      ) : null}
      {selected ? (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <nav aria-label="Your offers">
            <ul className="space-y-2">
              {offers.map((o) => {
                const active = o.id === selected.id;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => router.replace(`${pathname}?offer=${o.id}`, { scroll: false })}
                      className={cn(
                        "w-full rounded-xl border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-ring",
                        active ? "border-gold bg-card shadow-md" : "bg-card/60 hover:bg-card",
                      )}
                    >
                      <StatusBadge map={OFFER_STATUS} value={o.status} />
                      <p className="mt-2 line-clamp-2 font-serif text-lg leading-snug">{o.listing.title}</p>
                      <p className="tabular mt-1 text-sm">{formatMoney(o.current.amount_cents)}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.history.length} version{o.history.length > 1 ? "s" : ""} · submitted {formatDate(o.created_at)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <OfferDetail key={selected.id} offer={selected} />
        </div>
      ) : null}
    </div>
  );
}

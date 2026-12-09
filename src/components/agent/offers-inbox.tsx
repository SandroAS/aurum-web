"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckIcon, ClockIcon, ExternalLinkIcon, HandshakeIcon, Loader2Icon, XIcon } from "lucide-react";
import { CounterOfferDialog } from "@/components/offers/counter-offer-dialog";
import { OfferThread } from "@/components/offers/offer-thread";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Offer } from "@/lib/api/types";
import { formatMoney, formatPercent, formatPriceShort, formatRelative } from "@/lib/format";
import { OFFER_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

type Tab = "OPEN" | "ACCEPTED" | "CLOSED" | "ALL";
const inTab = (o: Offer, t: Tab) =>
  t === "ALL" || (t === "OPEN" ? ["SUBMITTED", "COUNTERED"].includes(o.status) : t === "ACCEPTED" ? o.status === "ACCEPTED" : ["REJECTED", "WITHDRAWN", "EXPIRED"].includes(o.status));

function OfferDetail({ offer }: { offer: Offer }) {
  const qc = useQueryClient();
  const [confirmReject, setConfirmReject] = useState(false);
  const open = ["SUBMITTED", "COUNTERED"].includes(offer.status);
  const buyerMoved = offer.history.at(-1)?.by === "BUYER";
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: qk.agentOffers }), qc.invalidateQueries({ queryKey: qk.agentDashboard }), qc.invalidateQueries({ queryKey: qk.agentDeals })]);
  const accept = useMutation({
    mutationFn: () => api.offers.accept(offer.id),
    onSuccess: async () => {
      toast.success("Offer accepted — a deal is open in escrow", { action: { label: "View deals", onClick: () => (window.location.href = "/agent/deals") } });
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const reject = useMutation({
    mutationFn: () => api.offers.reject(offer.id),
    onSuccess: async () => {
      toast.success("Offer rejected");
      setConfirmReject(false);
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const pct = offer.listing.price_cents ? offer.current.amount_cents / offer.listing.price_cents : null;

  return (
    <Card className="overflow-hidden">
      <div className="relative h-40 bg-muted">
        {offer.listing.cover_url ? <Image src={offer.listing.cover_url} alt="" fill sizes="(min-width: 1280px) 60vw, 100vw" className="object-cover" /> : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
        <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-4 text-white">
          <div>
            <p className="text-[0.7rem] uppercase tracking-[0.2em] opacity-80">{offer.listing.address.neighborhood}</p>
            <h2 className="font-serif text-2xl">{offer.listing.title}</h2>
          </div>
          <Link href={`/listings/${offer.listing.slug}`} target="_blank" className="inline-flex items-center gap-1 text-xs opacity-90 hover:underline">
            Listing <ExternalLinkIcon className="size-3" />
          </Link>
        </div>
      </div>
      <CardHeader className="gap-4 border-b">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserAvatar name={offer.buyer.name} src={offer.buyer.avatar_url} />
            <div>
              <p className="font-medium">{offer.buyer.name}</p>
              <p className="text-xs text-muted-foreground">{offer.buyer.email}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="tabular font-serif text-3xl">{formatMoney(offer.current.amount_cents)}</p>
            <p className="text-xs text-muted-foreground">
              {pct ? `${formatPercent(pct)} of ${formatPriceShort(offer.listing.price_cents)} list` : null}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <StatusBadge map={OFFER_STATUS} value={offer.status} />
            {open ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <ClockIcon className="size-3" /> Expires {formatRelative(offer.expires_at)}
              </span>
            ) : null}
          </div>
          {open ? (
            <div className="flex flex-wrap gap-2">
              {buyerMoved ? (
                <>
                  <Button variant="gold" onClick={() => accept.mutate()} disabled={accept.isPending}>
                    {accept.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Accept
                  </Button>
                  <CounterOfferDialog offer={offer} invalidate={[qk.agentOffers]} />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Waiting for the buyer to respond to your counter.</p>
              )}
              <Button variant="ghost" onClick={() => setConfirmReject(true)}>
                <XIcon /> Reject
              </Button>
            </div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        <OfferThread offer={offer} perspective="AGENT" />
      </CardContent>
      <Dialog open={confirmReject} onOpenChange={setConfirmReject}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject this offer?</DialogTitle>
            <DialogDescription>
              {offer.buyer.name}&apos;s offer of {formatMoney(offer.current.amount_cents)} will be closed. Consider a counter-offer to keep the conversation going.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmReject(false)}>
              Keep negotiating
            </Button>
            <Button variant="destructive" onClick={() => reject.mutate()} disabled={reject.isPending}>
              {reject.isPending ? <Loader2Icon className="animate-spin" /> : null} Reject offer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function OffersInbox() {
  const q = useQuery({ queryKey: qk.agentOffers, queryFn: () => api.agent.offers() });
  const [tab, setTab] = useState<Tab>("OPEN");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const offers = useMemo(() => [...(q.data?.data ?? [])].sort((a, b) => (b.history.at(-1)?.created_at ?? "").localeCompare(a.history.at(-1)?.created_at ?? "")), [q.data]);
  const list = offers.filter((o) => inTab(o, tab));
  const selected = list.find((o) => o.id === selectedId) ?? list[0];

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Negotiations" title="Offers" description="Every offer on your listings, with the full negotiation history." />
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          {(["OPEN", "ACCEPTED", "CLOSED", "ALL"] as Tab[]).map((t) => (
            <TabsTrigger key={t} value={t}>
              {t === "OPEN" ? "Open" : t === "ACCEPTED" ? "Accepted" : t === "CLOSED" ? "Closed" : "All"}
              <span className="tabular text-xs text-muted-foreground">{offers.filter((o) => inTab(o, t)).length}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {q.isPending ? (
        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={HandshakeIcon} title="No offers here" description="Offers submitted on your listings will land in this inbox." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <ul className="space-y-2" aria-label="Offers">
            {list.map((o) => {
              const awaiting = ["SUBMITTED", "COUNTERED"].includes(o.status) && o.history.at(-1)?.by === "BUYER";
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(o.id)}
                    aria-current={selected?.id === o.id}
                    className={cn("w-full rounded-xl border bg-card p-4 text-left transition-colors hover:border-gold/50", selected?.id === o.id && "border-gold ring-1 ring-gold/40")}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-medium">{o.listing.title}</p>
                      {awaiting ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" aria-label="Awaiting your response" /> : null}
                    </div>
                    <p className="text-sm text-muted-foreground">{o.buyer.name}</p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="tabular font-serif text-lg">{formatPriceShort(o.current.amount_cents)}</span>
                      <StatusBadge map={OFFER_STATUS} value={o.status} />
                    </div>
                    <p className="mt-1 text-[0.7rem] text-muted-foreground">
                      v{o.history.length} · {formatRelative(o.history.at(-1)?.created_at)}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
          {selected ? <OfferDetail key={selected.id} offer={selected} /> : null}
        </div>
      )}
    </div>
  );
}

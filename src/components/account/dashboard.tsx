"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRightIcon,
  BellIcon,
  CalendarClockIcon,
  FileSignatureIcon,
  HandshakeIcon,
  HeartIcon,
  KeyRoundIcon,
  ReceiptIcon,
  VideoIcon,
  WrenchIcon,
} from "lucide-react";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { MilestoneStepper } from "@/components/deals/milestone-stepper";
import { ListingCard, ListingCardSkeleton } from "@/components/listing/listing-card";
import { TermsSummary } from "@/components/offers/offer-thread";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/avatar";
import { api } from "@/lib/api/browser";
import { formatDate, formatDateTime, formatMoney, formatPeriod, formatRelative } from "@/lib/format";
import { DEAL_STATUS, INVOICE_STATUS, OFFER_STATUS, SHOWING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { DASH_NOTIF_KEY } from "./keys";
import { cn } from "@/lib/utils";
import { ListingThumb } from "./bits";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function AccountDashboard({ firstName }: { firstName: string }) {
  const favorites = useQuery({ queryKey: qk.favorites, queryFn: () => api.me.favorites() });
  const showings = useQuery({ queryKey: qk.myShowings, queryFn: () => api.me.showings() });
  const offers = useQuery({ queryKey: qk.myOffers, queryFn: () => api.me.offers() });
  const deals = useQuery({ queryKey: qk.myDeals, queryFn: () => api.me.deals() });
  const leases = useQuery({ queryKey: qk.myLeases, queryFn: () => api.me.leases() });
  const invoices = useQuery({ queryKey: qk.myInvoices, queryFn: () => api.me.rentInvoices() });
  const maintenance = useQuery({ queryKey: qk.myMaintenance, queryFn: () => api.me.maintenance() });
  const notifications = useQuery({ queryKey: DASH_NOTIF_KEY, queryFn: () => api.me.notifications() });
  const recommended = useQuery({ queryKey: qk.listings({ sort: "newest", limit: 3 }), queryFn: () => api.listings.search({ sort: "newest", limit: 3 }) });

  const upcoming = (showings.data?.data ?? [])
    .filter((s) => ["REQUESTED", "CONFIRMED", "RESCHEDULED"].includes(s.status))
    .sort((a, b) => (a.confirmed_slot ?? a.requested_slots[0])!.starts_at.localeCompare((b.confirmed_slot ?? b.requested_slots[0])!.starts_at));
  const activeOffers = (offers.data?.data ?? []).filter((o) => ["SUBMITTED", "COUNTERED"].includes(o.status));
  const openDeals = (deals.data?.data ?? []).filter((d) => !["CLOSED", "CANCELED"].includes(d.status));
  const deal = openDeals[0];
  const lease = (leases.data?.data ?? []).find((l) => l.status === "ACTIVE");
  const openInvoice = (invoices.data?.data ?? []).find((i) => ["OPEN", "OVERDUE", "PROCESSING"].includes(i.status));
  const openMaint = (maintenance.data?.data ?? []).filter((m) => !["RESOLVED", "CLOSED"].includes(m.status));
  const isBuyer = activeOffers.length > 0 || openDeals.length > 0 || (favorites.data?.data.length ?? 0) > 0;
  const isTenant = !!lease;
  const offer = activeOffers[0];
  const next = upcoming[0];
  const unread = (notifications.data?.data ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-2xl border bg-ink px-6 py-8 text-ivory sm:px-10 sm:py-10">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-gold/20 blur-3xl" />
        <p className="eyebrow text-gold">{formatDate(new Date(), "EEEE, MMMM d")}</p>
        <h1 className="mt-3 font-serif text-3xl sm:text-5xl">
          {greeting()}, {firstName}.
        </h1>
        <p className="mt-3 max-w-xl text-sm text-ivory/70">
          {offer
            ? `Your offer on ${offer.listing.title} is ${OFFER_STATUS[offer.status].label.toLowerCase()} — the next move is ${offer.history.at(-1)?.by === "AGENT" ? "yours" : "with the sellers"}.`
            : isTenant
              ? `Welcome home to ${lease.property.name}. Everything about your residence lives here.`
              : "Your private view of every home, showing and offer."}
          {unread ? ` You have ${unread} unread update${unread > 1 ? "s" : ""}.` : ""}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {offer ? (
            <Button asChild variant="gold" size="sm">
              <Link href={`/account/offers?offer=${offer.id}`}>
                Review negotiation <ArrowRightIcon />
              </Link>
            </Button>
          ) : null}
          {openInvoice ? (
            <Button asChild variant="gold" size="sm">
              <Link href="/account/rent">
                Pay {formatPeriod(openInvoice.period, "MMMM")} rent <ArrowRightIcon />
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="glass" size="sm">
            <Link href="/search">Browse homes</Link>
          </Button>
        </div>
      </section>

      {isBuyer || !isTenant ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Saved homes" value={favorites.data?.data.length ?? "—"} icon={HeartIcon} hint="in your collection" />
          <StatCard label="Upcoming showings" value={upcoming.length} icon={CalendarClockIcon} hint={next ? formatRelative((next.confirmed_slot ?? next.requested_slots[0])!.starts_at) : "none scheduled"} />
          <StatCard label="Active offers" value={activeOffers.length} icon={HandshakeIcon} hint={offer ? `${formatMoney(offer.current.amount_cents)} current` : "no open offers"} />
          <StatCard
            label="Escrow progress"
            value={deal ? `${deal.milestones.filter((m) => m.status !== "PENDING").length}/${deal.milestones.length}` : "—"}
            icon={FileSignatureIcon}
            hint={deal ? DEAL_STATUS[deal.status].label : "no deal in escrow"}
          />
        </div>
      ) : null}
      {isTenant && !isBuyer ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Next rent" value={openInvoice ? formatMoney(openInvoice.amount_cents + openInvoice.late_fee_cents) : "Paid"} icon={ReceiptIcon} hint={openInvoice ? `due ${formatDate(openInvoice.due_date)}` : "you're all set"} />
          <StatCard label="Lease ends" value={formatDate(lease.end_date, "MMM yyyy")} icon={KeyRoundIcon} hint={formatRelative(lease.end_date)} />
          <StatCard label="Open requests" value={openMaint.length} icon={WrenchIcon} hint="maintenance" />
          <StatCard label="Autopay" value={lease.autopay ? "On" : "Off"} icon={BellIcon} hint={lease.autopay ? `drafts on day ${lease.due_day}` : "turn on in Lease & rent"} />
        </div>
      ) : null}

      {deal ? (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1">
              <p className="eyebrow">In escrow</p>
              <CardTitle className="text-2xl">{deal.listing.title}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {formatMoney(deal.price_cents)} · earnest money {formatMoney(deal.earnest_money.amount_cents)}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusBadge map={DEAL_STATUS} value={deal.status} />
              <Button asChild size="sm" variant="outline">
                <Link href={`/account/deals/${deal.id}`}>
                  Open tracker <ArrowRightIcon />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <MilestoneStepper milestones={deal.milestones} />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {offer ? (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Active offer</CardTitle>
                <StatusBadge map={OFFER_STATUS} value={offer.status} />
              </CardHeader>
              <CardContent className="space-y-5">
                <ListingThumb listing={offer.listing} size="lg" />
                <TermsSummary terms={offer.current} />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <p className="text-xs text-muted-foreground">
                    Version {offer.history.length} · expires {formatRelative(offer.expires_at)}
                  </p>
                  <Button asChild size="sm">
                    <Link href={`/account/offers?offer=${offer.id}`}>
                      {offer.history.at(-1)?.by === "AGENT" ? "Respond to counter" : "View thread"} <ArrowRightIcon />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {isTenant ? (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>Your residence</CardTitle>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/account/rent">
                    Lease & rent <ArrowRightIcon />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="font-serif text-xl">{lease.property.name}</p>
                  <p className="text-sm text-muted-foreground">
                    Unit {lease.unit.label} · {formatMoney(lease.rent_cents)}/mo
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatDate(lease.start_date)} – {formatDate(lease.end_date)}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/40 p-4">
                  {openInvoice ? (
                    <>
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">{formatPeriod(openInvoice.period, "MMMM yyyy")}</p>
                        <StatusBadge map={INVOICE_STATUS} value={openInvoice.status} />
                      </div>
                      <p className="tabular mt-2 font-serif text-2xl">{formatMoney(openInvoice.amount_cents + openInvoice.late_fee_cents)}</p>
                      <p className="text-xs text-muted-foreground">Due {formatDate(openInvoice.due_date)}</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">No balance due. Thank you!</p>
                  )}
                </div>
                {openMaint.length ? (
                  <p className="text-sm text-muted-foreground sm:col-span-2">
                    <WrenchIcon className="mr-1.5 inline size-4" aria-hidden />
                    {openMaint.length} open maintenance request{openMaint.length > 1 ? "s" : ""} —{" "}
                    <Link href="/account/maintenance" className="underline underline-offset-4">
                      track status
                    </Link>
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Next showing</CardTitle>
              <Link href="/account/showings" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                All showings
              </Link>
            </CardHeader>
            <CardContent>
              {next ? (
                <div className="space-y-4">
                  <ListingThumb listing={next.listing} />
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-gold-soft/40 p-3">
                    <div>
                      <p className="text-sm font-medium">{formatDateTime((next.confirmed_slot ?? next.requested_slots[0])!.starts_at)}</p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        {next.kind === "VIDEO" ? <VideoIcon className="size-3" /> : null}
                        {next.kind === "VIDEO" ? "Video tour" : "In person"} · with {next.agent.name}
                      </p>
                    </div>
                    <StatusBadge map={SHOWING_STATUS} value={next.status} />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No upcoming showings. Request one from any listing page.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Recent updates</CardTitle>
              <Link href="/account/notifications" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent>
              <ul className="space-y-4">
                {(notifications.data?.data ?? []).slice(0, 4).map((n) => (
                  <li key={n.id} className="flex gap-3">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-border" : "bg-gold")} aria-hidden />
                    <div className="min-w-0">
                      <Link href={n.link ?? "/account/notifications"} className="text-sm font-medium hover:underline">
                        {n.title}
                      </Link>
                      <p className="line-clamp-1 text-xs text-muted-foreground">{n.body}</p>
                    </div>
                    <span className="ml-auto shrink-0 text-[0.7rem] text-muted-foreground">{formatRelative(n.created_at)}</span>
                  </li>
                ))}
                {notifications.data && notifications.data.data.length === 0 ? <li className="text-sm text-muted-foreground">You&apos;re all caught up.</li> : null}
              </ul>
            </CardContent>
          </Card>

          {deal ? (
            <Card>
              <CardContent className="flex items-center gap-3 p-5">
                <UserAvatar name={deal.agent.name} src={deal.agent.avatar_url} className="size-11" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Your Aurum advisor</p>
                  <p className="font-medium">{deal.agent.name}</p>
                  {deal.agent.phone ? <p className="text-xs text-muted-foreground">{deal.agent.phone}</p> : null}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <p className="eyebrow">Curated for you</p>
            <h2 className="mt-2 font-serif text-3xl">New to the collection</h2>
          </div>
          <Button asChild variant="link">
            <Link href="/search">
              See all <ArrowRightIcon />
            </Link>
          </Button>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {recommended.data
            ? recommended.data.data.slice(0, 3).map((l) => <ListingCard key={l.id} listing={l} sizes="(min-width:1280px) 25vw, (min-width:640px) 45vw, 100vw" />)
            : Array.from({ length: 3 }, (_, i) => <ListingCardSkeleton key={i} />)}
        </div>
      </section>
    </div>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, BadgeCheckIcon, CalendarIcon, FileTextIcon, MailIcon, PhoneIcon } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { StatusBadge } from "@/components/common/status-badge";
import { MilestoneStepper } from "@/components/deals/milestone-stepper";
import { PaymentStep } from "@/components/payments/payment-step";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/avatar";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api/browser";
import { formatDate, formatMoney, formatRelative } from "@/lib/format";
import { DEAL_STATUS, EARNEST_STATUS, MILESTONE_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { SignDocumentDialog } from "./sign-document-dialog";

export function DealTracker({ id }: { id: string }) {
  const qc = useQueryClient();
  const { data: user } = useSession();
  const q = useQuery({
    queryKey: qk.deal(id),
    queryFn: () => api.deals.get(id),
    // Poll while the payment processor is settling earnest money.
    refetchInterval: (query) => (query.state.data?.earnest_money.status === "PROCESSING" ? 1500 : false),
  });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-[600px] rounded-2xl" />;
  const d = q.data;
  const em = d.earnest_money;
  const closing = d.milestones.find((m) => m.key === "CLOSING");
  const next = d.milestones.find((m) => m.status === "PENDING");
  const unsigned = d.documents.filter((doc) => !doc.signed).length;

  return (
    <div data-testid="deal-tracker" className="space-y-8">
      <Button asChild variant="ghost" size="sm" className="-ml-3">
        <Link href="/account/deals">
          <ArrowLeftIcon /> All deals
        </Link>
      </Button>

      <section className="relative overflow-hidden rounded-2xl bg-ink text-ivory">
        {d.listing.cover_url ? <Image src={d.listing.cover_url} alt="" fill priority sizes="100vw" className="object-cover opacity-45" /> : null}
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-transparent" />
        <div className="relative flex flex-col gap-6 p-6 sm:p-10 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow text-gold">Escrow · {d.listing.address.neighborhood}</p>
            <h1 className="mt-3 font-serif text-3xl sm:text-5xl">{d.listing.title}</h1>
            <p className="mt-2 text-sm text-ivory/70">
              {d.listing.address.line1}, {d.listing.address.city}, {d.listing.address.state}
            </p>
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <p className="tabular font-serif text-4xl">{formatMoney(d.price_cents)}</p>
            <Badge variant="glass" className="border-gold/50 text-gold">
              {DEAL_STATUS[d.status].label}
            </Badge>
            <p className="text-xs text-ivory/60">
              Closing {formatDate(closing?.due_at, "MMMM d, yyyy")} · {formatRelative(closing?.due_at)}
            </p>
          </div>
        </div>
      </section>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-xl">Milestones</CardTitle>
          {next ? <p className="text-sm text-muted-foreground">Next up: {MILESTONE_LABEL[next.key]}</p> : <p className="text-sm text-success">All milestones complete</p>}
        </CardHeader>
        <CardContent className="pt-4">
          <MilestoneStepper milestones={d.milestones} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xl">Earnest money</CardTitle>
            <StatusBadge map={EARNEST_STATUS} value={em.status} />
          </CardHeader>
          <CardContent>
            {em.status === "PENDING" || em.status === "FAILED" || em.status === "PROCESSING" || em.status === "HELD" ? (
              <PaymentStep
                amountCents={em.amount_cents}
                title="Wire to escrow"
                description={`Due ${formatDate(d.milestones.find((m) => m.key === "EARNEST_MONEY")?.due_at)} · held by Pacific Coast Escrow`}
                status={em.status}
                start={(key) => api.deals.payEarnestMoney(d.id, key)}
                onStarted={(res) => {
                  qc.setQueryData(qk.deal(d.id), { ...d, earnest_money: { ...em, status: res.status as typeof em.status, payment_intent_client_secret: res.payment_intent_client_secret } });
                  qc.invalidateQueries({ queryKey: qk.myDeals });
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {formatMoney(em.amount_cents)} — {EARNEST_STATUS[em.status].label.toLowerCase()}.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xl">Documents</CardTitle>
            <p className="text-sm text-muted-foreground">{unsigned ? `${unsigned} awaiting your signature` : "All signed"}</p>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {d.documents.map((doc) => (
                <li key={doc.id} className="flex items-center gap-3 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                    <FileTextIcon className="size-4 text-muted-foreground" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{doc.name}</p>
                    <p className="text-xs text-muted-foreground">{doc.signed ? `Signed ${formatDate(doc.signed_at)}` : doc.kind.replaceAll("_", " ").toLowerCase()}</p>
                  </div>
                  {doc.signed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                      <BadgeCheckIcon className="size-4" aria-hidden /> Signed
                    </span>
                  ) : (
                    <SignDocumentDialog deal={d} doc={doc} defaultName={user?.name} />
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Key dates</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Offer accepted</dt>
                <dd className="font-medium">{formatDate(d.created_at)}</dd>
              </div>
              {d.milestones
                .filter((m) => m.status === "PENDING")
                .slice(0, 3)
                .map((m) => (
                  <div key={m.key}>
                    <dt className="text-xs text-muted-foreground">{MILESTONE_LABEL[m.key]}</dt>
                    <dd className="flex items-center gap-1.5 font-medium">
                      <CalendarIcon className="size-3.5 text-gold-strong" aria-hidden />
                      {formatDate(m.due_at)}
                    </dd>
                  </div>
                ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Your advisor</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-4">
            <UserAvatar name={d.agent.name} src={d.agent.avatar_url} className="size-14" />
            <div className="min-w-0 space-y-1 text-sm">
              <p className="font-serif text-lg">{d.agent.name}</p>
              {d.agent.phone ? (
                <a href={`tel:${d.agent.phone}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                  <PhoneIcon className="size-3.5" aria-hidden /> {d.agent.phone}
                </a>
              ) : null}
              {d.agent.email ? (
                <a href={`mailto:${d.agent.email}`} className="flex items-center gap-1.5 truncate text-muted-foreground hover:text-foreground">
                  <MailIcon className="size-3.5" aria-hidden /> {d.agent.email}
                </a>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

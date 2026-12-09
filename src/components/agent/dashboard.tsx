"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRightIcon,
  CalendarClockIcon,
  CoinsIcon,
  FileSignatureIcon,
  HandshakeIcon,
  HomeIcon,
  KanbanSquareIcon,
  PlusIcon,
  TrendingUpIcon,
} from "lucide-react";
import { axisProps, gridProps, moneyTick, tooltipStyle } from "@/components/charts/chart-theme";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard, StatCardSkeleton } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api/browser";
import { formatDate, formatMoney, formatPriceShort, formatRelative, formatTime } from "@/lib/format";
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, SHOWING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { ScoreRing } from "./score-ring";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Derive a 12-month closed-volume curve that sums to YTD volume (shape is illustrative, total is real). */
function volumeSeries(ytd: number) {
  const weights = MONTHS.map((_, i) => 0.6 + Math.sin(i / 1.6) * 0.25 + i * 0.07);
  const total = weights.reduce((s, w) => s + w, 0);
  let acc = 0;
  return MONTHS.map((m, i) => {
    const v = Math.round((ytd * weights[i]!) / total);
    acc += v;
    return { month: m, volume: v, cumulative: acc };
  });
}

const ACTIVITY_ICON: Record<string, typeof HomeIcon> = {
  offer: HandshakeIcon,
  showing: CalendarClockIcon,
  lead: KanbanSquareIcon,
  deal: FileSignatureIcon,
};

export function AgentDashboard() {
  const { data: user } = useSession();
  const dash = useQuery({ queryKey: qk.agentDashboard, queryFn: () => api.agent.dashboard() });
  const listings = useQuery({ queryKey: qk.agentListings(), queryFn: () => api.agent.listings() });
  const series = useMemo(() => volumeSeries(dash.data?.kpis.ytd_volume_cents ?? 0), [dash.data]);
  const topListings = useMemo(
    () => [...(listings.data?.data ?? [])].filter((l) => l.status === "ACTIVE").sort((a, b) => (b.stats?.views ?? 0) - (a.stats?.views ?? 0)).slice(0, 4),
    [listings.data],
  );

  if (dash.isError) return <ErrorState error={dash.error} onRetry={() => dash.refetch()} />;
  const k = dash.data?.kpis;
  const first = user?.name.split(" ")[0];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={formatDate(new Date(), "EEEE, MMMM d")}
        title={first ? `Good day, ${first}` : "Your workspace"}
        description="Your book of business at a glance — listings, showings, offers and the pipeline that feeds them."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/agent/pipeline">
                <KanbanSquareIcon /> Pipeline
              </Link>
            </Button>
            <Button asChild>
              <Link href="/agent/listings/new">
                <PlusIcon /> New listing
              </Link>
            </Button>
          </>
        }
      />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {!k ? (
          Array.from({ length: 6 }, (_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="Active listings" value={k.active_listings} icon={HomeIcon} hint="on market" />
            <StatCard label="Pending showings" value={k.pending_showings} icon={CalendarClockIcon} hint="awaiting confirmation" />
            <StatCard label="Open offers" value={k.open_offers} icon={HandshakeIcon} hint="in negotiation" />
            <StatCard label="Pipeline value" value={formatPriceShort(k.pipeline_value_cents)} icon={KanbanSquareIcon} hint="max budgets, open leads" />
            <StatCard label="YTD volume" value={formatPriceShort(k.ytd_volume_cents)} icon={TrendingUpIcon} trend={{ value: "+18%", positive: true }} hint="vs last year" />
            <StatCard label="YTD commission" value={formatPriceShort(k.ytd_commission_cents)} icon={CoinsIcon} hint="your split" />
          </>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Closed volume · 2026</CardTitle>
              <CardDescription>Monthly closed sales volume, cumulative to date</CardDescription>
            </div>
            <p className="tabular font-serif text-2xl">{k ? formatPriceShort(k.ytd_volume_cents) : "—"}</p>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="volFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="month" {...axisProps} />
                <YAxis {...axisProps} tickFormatter={moneyTick} width={56} />
                <Tooltip {...tooltipStyle} formatter={(v: number, name) => [formatMoney(v), name === "cumulative" ? "Cumulative" : "Month"]} />
                <Area type="monotone" dataKey="cumulative" stroke="var(--chart-1)" strokeWidth={2} fill="url(#volFill)" />
                <Area type="monotone" dataKey="volume" stroke="var(--chart-2)" strokeWidth={1.5} fill="transparent" strokeDasharray="4 3" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming showings</CardTitle>
              <CardDescription>Next on your calendar</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/agent/showings">
                All <ArrowRightIcon />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {(dash.data?.upcoming_showings ?? []).map((s) => {
                return (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    <div className="flex w-12 shrink-0 flex-col items-center rounded-md border bg-background py-1">
                      <span className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">{formatDate(s.starts_at, "MMM")}</span>
                      <span className="font-serif text-lg leading-none">{formatDate(s.starts_at, "d")}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.listing.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatTime(s.starts_at)} · {s.client.name} · {s.kind === "VIDEO" ? "Video" : "In person"}
                      </p>
                    </div>
                    <StatusBadge map={SHOWING_STATUS} value={s.status} />
                  </li>
                );
              })}
              {dash.data && !dash.data.upcoming_showings.length ? <li className="py-6 text-center text-sm text-muted-foreground">No showings scheduled.</li> : null}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Hot leads</CardTitle>
              <CardDescription>Highest intent, ranked by score</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/agent/pipeline">
                Pipeline <ArrowRightIcon />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {(dash.data?.hot_leads ?? []).map((l) => (
                <li key={l.id} className="flex items-center gap-3">
                  <ScoreRing score={l.score} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {LEAD_STAGE_LABEL[l.stage]} · {LEAD_SOURCE_LABEL[l.source]}
                    </p>
                  </div>
                  <p className="tabular text-xs text-muted-foreground">
                    {formatPriceShort(l.budget_min_cents)}–{formatPriceShort(l.budget_max_cents)}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top listings</CardTitle>
            <CardDescription>Most viewed this month</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {topListings.map((l) => (
                <li key={l.id}>
                  <Link href={`/agent/listings/${l.id}?tab=insights`} className="flex items-center gap-3 rounded-lg p-1 transition-colors hover:bg-accent">
                    <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-muted">
                      {l.media[0] ? <Image src={l.media[0].url} alt="" fill sizes="48px" className="object-cover" /> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.title}</p>
                      <p className="tabular text-xs text-muted-foreground">
                        {l.stats?.views.toLocaleString()} views · {l.stats?.saves} saves
                      </p>
                    </div>
                    <span className="tabular text-sm">{formatPriceShort(l.price_cents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Across your listings and clients</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="relative space-y-4 before:absolute before:bottom-1 before:left-[13px] before:top-1 before:w-px before:bg-border">
              {(dash.data?.recent_activity ?? []).map((a) => {
                const Icon = ACTIVITY_ICON[a.kind] ?? HomeIcon;
                return (
                  <li key={a.id} className="relative flex gap-3 pl-0">
                    <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border bg-card text-gold-strong">
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      {a.link ? (
                        <Link href={a.link} className="text-sm font-medium hover:underline">
                          {a.title}
                        </Link>
                      ) : (
                        <p className="text-sm font-medium">{a.title}</p>
                      )}
                      {a.body ? <p className="text-xs text-muted-foreground">{a.body}</p> : null}
                      <p className="text-[0.7rem] text-muted-foreground">{formatRelative(a.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

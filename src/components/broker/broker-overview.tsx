"use client";

import { useQuery } from "@tanstack/react-query";
import { ActivityIcon, BadgeDollarSignIcon, CalendarClockIcon, HomeIcon, LandmarkIcon, TargetIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisProps, CHART_COLORS, gridProps, moneyTick, tooltipStyle } from "@/components/charts/chart-theme";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard, StatCardSkeleton } from "@/components/common/stat-card";
import { UserAvatar } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import type { ListingStatus } from "@/lib/api/types";
import { formatMoney, formatPercent, formatPeriod, formatPriceShort } from "@/lib/format";
import { LISTING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

const STATUS_ORDER: ListingStatus[] = ["ACTIVE", "COMING_SOON", "UNDER_CONTRACT", "SOLD", "DRAFT", "OFF_MARKET"];
const STATUS_COLOR: Record<ListingStatus, string> = {
  ACTIVE: "var(--chart-1)",
  COMING_SOON: "var(--chart-4)",
  UNDER_CONTRACT: "var(--chart-5)",
  SOLD: "var(--chart-2)",
  DRAFT: "var(--chart-3)",
  OFF_MARKET: "var(--muted-foreground)",
};

export function BrokerOverview() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: qk.brokerOverview, queryFn: () => api.broker.overview() });

  return (
    <div data-testid="broker-overview">
      <PageHeader eyebrow="Aurum Estates · 2026" title="Brokerage overview" description="Gross commission income, sales volume and agent production across the brokerage, year to date." />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {isLoading || !data ? (
          Array.from({ length: 6 }, (_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="GCI YTD" value={formatPriceShort(data.kpis.gci_ytd_cents)} icon={BadgeDollarSignIcon} hint="gross commission income" />
            <StatCard label="Volume YTD" value={formatPriceShort(data.kpis.volume_ytd_cents)} icon={LandmarkIcon} hint="closed sales" />
            <StatCard label="Active listings" value={data.kpis.active_listings} icon={HomeIcon} hint="on market now" />
            <StatCard label="Under contract" value={data.kpis.under_contract} icon={ActivityIcon} hint="pending close" />
            <StatCard label="Avg. days on market" value={data.kpis.avg_days_on_market} icon={CalendarClockIcon} hint="active inventory" />
            <StatCard label="Conversion" value={formatPercent(data.kpis.conversion_rate)} icon={TargetIcon} hint="lead → closed" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Volume &amp; GCI by month</CardTitle>
            <CardDescription>Bars show closed volume; the line tracks gross commission income.</CardDescription>
          </CardHeader>
          <CardContent>
            {!data ? (
              <Skeleton className="h-80 w-full" />
            ) : (
              <>
                <div className="mb-3 flex gap-5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: CHART_COLORS.secondary }} />Volume</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: CHART_COLORS.primary }} />GCI</span>
                </div>
                <div className="h-80" role="img" aria-label="Monthly sales volume and gross commission income">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.volume_by_month} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="month" {...axisProps} tickFormatter={(m: string) => formatPeriod(m, "MMM")} />
                      <YAxis yAxisId="v" {...axisProps} tickFormatter={moneyTick} width={60} />
                      <YAxis yAxisId="g" orientation="right" {...axisProps} tickFormatter={moneyTick} width={56} />
                      <Tooltip
                        {...tooltipStyle}
                        labelFormatter={(m) => formatPeriod(String(m))}
                        formatter={(v, name) => [formatMoney(Number(v)), name === "volume_cents" ? "Volume" : "GCI"]}
                      />
                      <Bar isAnimationActive={false} yAxisId="v" dataKey="volume_cents" fill={CHART_COLORS.secondary} radius={[4, 4, 0, 0]} maxBarSize={34} />
                      <Line isAnimationActive={false} yAxisId="g" dataKey="gci_cents" stroke={CHART_COLORS.primary} strokeWidth={2.5} dot={{ r: 3, fill: CHART_COLORS.primary }} type="monotone" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Deals closed per month</CardTitle>
            <CardDescription>Transaction count across all agents.</CardDescription>
          </CardHeader>
          <CardContent>
            {!data ? (
              <Skeleton className="h-80 w-full" />
            ) : (
              <div className="h-80" role="img" aria-label="Deals closed per month">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.volume_by_month} margin={{ top: 8, right: 0, left: -20, bottom: 0 }}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="month" {...axisProps} tickFormatter={(m: string) => formatPeriod(m, "MMM")[0] ?? ""} />
                    <YAxis {...axisProps} allowDecimals={false} />
                    <Tooltip {...tooltipStyle} labelFormatter={(m) => formatPeriod(String(m))} formatter={(v) => [v, "Deals"]} />
                    <Bar isAnimationActive={false} dataKey="deals" fill={CHART_COLORS.primary} radius={[4, 4, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Agent leaderboard</CardTitle>
            <CardDescription>Ranked by closed volume, year to date.</CardDescription>
          </CardHeader>
          <CardContent>
            {!data ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <ol className="divide-y">
                {data.leaderboard.map((row, i) => {
                  const total = data.leaderboard.reduce((s, r) => s + r.volume_cents, 0) || 1;
                  const share = row.volume_cents / total;
                  return (
                    <li key={row.agent.id} className="flex items-center gap-4 py-3">
                      <span className="w-6 font-serif text-2xl text-gold-strong tabular">{i + 1}</span>
                      <UserAvatar name={row.agent.name} src={row.agent.photo_url} className="size-10" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate font-medium">{row.agent.name}</p>
                          <p className="tabular text-sm font-medium">{formatPriceShort(row.volume_cents)}</p>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-gold" style={{ width: `${share * 100}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground tabular">
                          {row.deals} deals · {formatPriceShort(row.gci_cents)} GCI · {formatPercent(share, 0)} of volume
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inventory by status</CardTitle>
            <CardDescription>All brokerage listings.</CardDescription>
          </CardHeader>
          <CardContent>
            {!data ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <ListingsByStatus counts={data.listings_by_status} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ListingsByStatus({ counts }: { counts: Partial<Record<ListingStatus, number>> }) {
  const rows = STATUS_ORDER.map((s) => ({ status: s, count: counts[s] ?? 0 })).filter((r) => r.count > 0);
  const total = rows.reduce((s, r) => s + r.count, 0) || 1;
  return (
    <div>
      <p className="font-serif text-4xl tabular">{total}</p>
      <p className="text-xs text-muted-foreground">listings</p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full" role="img" aria-label="Listings by status">
        {rows.map((r) => (
          <div key={r.status} style={{ width: `${(r.count / total) * 100}%`, background: STATUS_COLOR[r.status] }} />
        ))}
      </div>
      <ul className="mt-5 space-y-2.5">
        {rows.map((r) => (
          <li key={r.status} className="flex items-center gap-2.5 text-sm">
            <span className="size-2.5 rounded-sm" style={{ background: STATUS_COLOR[r.status] }} />
            <span className="flex-1">{LISTING_STATUS[r.status].label}</span>
            <span className="tabular font-medium">{r.count}</span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular">{formatPercent(r.count / total, 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

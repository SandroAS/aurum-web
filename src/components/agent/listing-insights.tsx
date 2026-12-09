"use client";

import { useQuery } from "@tanstack/react-query";
import { Area, Bar, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarClockIcon, EyeIcon, HandshakeIcon, PercentIcon } from "lucide-react";
import { axisProps, gridProps, tooltipStyle } from "@/components/charts/chart-theme";
import { ErrorState } from "@/components/common/error-state";
import { StatCard, StatCardSkeleton } from "@/components/common/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import type { Listing } from "@/lib/api/types";
import { formatDate, formatMoney, formatPercent, formatPriceShort } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export function ListingInsights({ listing }: { listing: Listing }) {
  const q = useQuery({ queryKey: qk.insights(listing.id), queryFn: () => api.agent.insights(listing.id) });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const totalViews = d?.views_by_day.reduce((s, x) => s + x.views, 0) ?? 0;
  const totalSaves = d?.views_by_day.reduce((s, x) => s + x.saves, 0) ?? 0;

  // Price positioning: where the list price sits within the suggested range (with padding).
  const [lo, hi] = d?.suggested_price_range_cents ?? [0, 0];
  const price = listing.price_cents ?? 0;
  const pad = (hi - lo) * 0.6 || price * 0.1;
  const min = Math.min(lo, price) - pad;
  const max = Math.max(hi, price) + pad;
  const pos = (v: number) => `${((v - min) / (max - min || 1)) * 100}%`;
  const verdict = price < lo ? "Below the suggested range — expect strong demand." : price > hi ? "Above the suggested range — consider a price review." : "Within the suggested range.";

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!d ? (
          Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="Views · 30 days" value={totalViews.toLocaleString()} icon={EyeIcon} hint={`${totalSaves} saves`} />
            <StatCard label="Showings" value={d.showings} icon={CalendarClockIcon} hint="requested or held" />
            <StatCard label="Offers" value={d.offers} icon={HandshakeIcon} hint="received" />
            <StatCard label="Avg offer / list" value={d.avg_offer_pct_of_list ? formatPercent(d.avg_offer_pct_of_list) : "—"} icon={PercentIcon} hint="across offers" />
          </>
        )}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Engagement</CardTitle>
            <CardDescription>Daily views and saves, last 30 days</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {!d ? (
              <Skeleton className="size-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={d.views_by_day} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="date" {...axisProps} tickFormatter={(v: string) => formatDate(v, "MMM d")} minTickGap={24} />
                  <YAxis yAxisId="l" {...axisProps} width={40} />
                  <YAxis yAxisId="r" orientation="right" {...axisProps} width={30} />
                  <Tooltip {...tooltipStyle} labelFormatter={(v: string) => formatDate(v)} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  <Area yAxisId="l" type="monotone" dataKey="views" name="Views" stroke="var(--chart-1)" strokeWidth={2} fill="url(#viewsFill)" />
                  <Bar yAxisId="r" dataKey="saves" name="Saves" fill="var(--chart-2)" radius={[3, 3, 0, 0]} barSize={6} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Pricing intelligence</CardTitle>
            <CardDescription>From comparable sales within 25 km</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {!d ? (
              <Skeleton className="h-40" />
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Comps median $/sq ft</dt>
                    <dd className="tabular font-serif text-2xl">{formatMoney(d.comparables_median_price_per_sqft_cents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">This listing $/sq ft</dt>
                    <dd className="tabular font-serif text-2xl">{formatMoney(listing.price_per_sqft_cents)}</dd>
                  </div>
                </dl>
                <div>
                  <p className="mb-8 text-xs uppercase tracking-[0.18em] text-muted-foreground">Suggested range</p>
                  <div className="relative h-2 rounded-full bg-muted" role="img" aria-label={`Suggested ${formatMoney(lo)} to ${formatMoney(hi)}; list price ${formatMoney(price)}`}>
                    <div className="absolute inset-y-0 rounded-full bg-gold/60" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
                    <div className="absolute -top-7 -translate-x-1/2 text-center" style={{ left: pos(price) }}>
                      <span className="tabular whitespace-nowrap rounded bg-primary px-1.5 py-0.5 text-[0.65rem] text-primary-foreground">List {formatPriceShort(price)}</span>
                    </div>
                    <div className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 bg-primary" style={{ left: pos(price) }} />
                  </div>
                  <div className="tabular mt-3 flex justify-between text-xs text-muted-foreground">
                    <span>{formatPriceShort(lo)}</span>
                    <span>{formatPriceShort(hi)}</span>
                  </div>
                </div>
                <p className={cn("rounded-lg border p-3 text-sm", price > hi ? "border-warning/40 bg-warning/10" : "bg-muted/40")}>{verdict}</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangleIcon, Building2Icon, CircleDollarSignIcon, DoorOpenIcon, PercentIcon, WrenchIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisProps, CHART_COLORS, gridProps, moneyTick, tooltipStyle } from "@/components/charts/chart-theme";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard, StatCardSkeleton } from "@/components/common/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip as UiTooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api/browser";
import type { UnitStatus } from "@/lib/api/types";
import { formatMoney, formatPercent, formatPeriod, formatPriceShort } from "@/lib/format";
import { MAINTENANCE_STATUS, MAINTENANCE_STATUSES, UNIT_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const UNIT_COLOR: Record<UnitStatus, string> = {
  OCCUPIED: "bg-[var(--chart-1)]",
  VACANT: "bg-muted border border-dashed border-muted-foreground/40",
  MAINTENANCE: "bg-[var(--chart-5)]",
};

export function PmOverview() {
  const overview = useQuery({ queryKey: qk.pmOverview, queryFn: () => api.pm.overview() });
  const properties = useQuery({ queryKey: qk.pmProperties, queryFn: () => api.pm.properties() });
  const d = overview.data;
  const maintTotal = d ? Object.values(d.maintenance_by_status).reduce((s, n) => s + (n ?? 0), 0) : 0;

  return (
    <div data-testid="pm-overview">
      <PageHeader eyebrow="Aurum Residential" title="Portfolio overview" description="Occupancy, rent roll and collections across every managed property." />
      {overview.error ? <ErrorState error={overview.error} onRetry={() => overview.refetch()} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {!d ? (
          Array.from({ length: 6 }, (_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="Units" value={d.kpis.units} icon={Building2Icon} hint={`${properties.data?.data.length ?? "—"} properties`} />
            <StatCard label="Occupancy" value={formatPercent(d.kpis.occupancy_rate)} icon={PercentIcon} hint="leased units" />
            <StatCard label="Rent roll" value={formatPriceShort(d.kpis.rent_roll_cents)} icon={DoorOpenIcon} hint="monthly, active leases" />
            <StatCard label="Collected" value={formatPriceShort(d.kpis.collected_this_month_cents)} icon={CircleDollarSignIcon} hint="this month" />
            <StatCard label="Overdue" value={formatPriceShort(d.kpis.overdue_cents)} icon={AlertTriangleIcon} hint="incl. late fees" className={d.kpis.overdue_cents ? "border-destructive/30" : undefined} />
            <StatCard label="Open maintenance" value={d.kpis.open_maintenance} icon={WrenchIcon} hint="tickets in flight" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Collections by month</CardTitle>
            <CardDescription>Rent billed vs. collected.</CardDescription>
          </CardHeader>
          <CardContent>
            {!d ? (
              <Skeleton className="h-72 w-full" />
            ) : (
              <>
                <div className="mb-3 flex gap-5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: CHART_COLORS.secondary }} />Billed</span>
                  <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: CHART_COLORS.primary }} />Collected</span>
                </div>
                <div className="h-72" role="img" aria-label="Rent billed versus collected by month">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.collections_by_month} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barGap={4}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="month" {...axisProps} tickFormatter={(m: string) => formatPeriod(m, "MMM")} />
                      <YAxis {...axisProps} tickFormatter={moneyTick} width={56} />
                      <Tooltip {...tooltipStyle} labelFormatter={(m) => formatPeriod(String(m))} formatter={(v, n) => [formatMoney(Number(v)), n === "billed_cents" ? "Billed" : "Collected"]} />
                      <Bar isAnimationActive={false} dataKey="billed_cents" fill={CHART_COLORS.secondary} radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar isAnimationActive={false} dataKey="collected_cents" fill={CHART_COLORS.primary} radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Maintenance</CardTitle>
            <CardDescription>Tickets by status.</CardDescription>
          </CardHeader>
          <CardContent>
            {!d ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <ul className="space-y-3">
                {MAINTENANCE_STATUSES.map((s) => {
                  const n = d.maintenance_by_status[s] ?? 0;
                  return (
                    <li key={s}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{MAINTENANCE_STATUS[s].label}</span>
                        <span className="tabular font-medium">{n}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-gold" style={{ width: `${maintTotal ? (n / maintTotal) * 100 : 0}%` }} />
                      </div>
                    </li>
                  );
                })}
                <li className="pt-2">
                  <Link href="/manage/maintenance" className="text-sm font-medium underline-offset-4 hover:underline">Open maintenance board →</Link>
                </li>
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <CardTitle>Occupancy map</CardTitle>
            <CardDescription>Each tile is a unit.</CardDescription>
          </div>
          <div className="flex gap-4 text-xs text-muted-foreground">
            {(Object.keys(UNIT_COLOR) as UnitStatus[]).map((s) => (
              <span key={s} className="flex items-center gap-1.5"><span className={cn("size-3 rounded-sm", UNIT_COLOR[s])} />{UNIT_STATUS[s].label}</span>
            ))}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {!properties.data
            ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28" />)
            : properties.data.data.map((p) => {
                const occ = p.units.filter((u) => u.status === "OCCUPIED").length;
                return (
                  <Link key={p.id} href={`/manage/properties/${p.id}`} className="rounded-lg border p-4 transition-colors hover:border-gold/60">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-serif text-lg">{p.name}</p>
                      <p className="tabular text-xs text-muted-foreground">{occ}/{p.units.length}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{p.address.city}, {p.address.state}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p.units.map((u) => (
                        <UiTooltip key={u.id}>
                          <TooltipTrigger asChild>
                            <span className={cn("flex h-8 min-w-11 items-center justify-center rounded px-1.5 text-[0.65rem] font-medium", UNIT_COLOR[u.status], u.status === "OCCUPIED" && "text-ink")} aria-label={`Unit ${u.label}: ${UNIT_STATUS[u.status].label}`}>
                              {u.label}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {u.label} · {u.beds} bd · {formatMoney(u.rent_cents)}/mo · {UNIT_STATUS[u.status].label}
                          </TooltipContent>
                        </UiTooltip>
                      ))}
                    </div>
                  </Link>
                );
              })}
        </CardContent>
      </Card>
    </div>
  );
}

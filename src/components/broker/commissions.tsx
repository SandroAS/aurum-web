"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ReceiptIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisProps, CHART_COLORS, gridProps, moneyTick, tooltipStyle } from "@/components/charts/chart-theme";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard, StatCardSkeleton } from "@/components/common/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserAvatar } from "@/components/ui/avatar";
import { api } from "@/lib/api/browser";
import { formatDate, formatMoney, formatPeriod, formatPriceShort } from "@/lib/format";
import { qk } from "@/lib/query-keys";

export function Commissions() {
  const [period, setPeriod] = useState<string>("all");
  // All postings drive the period options; the filtered query hits the API with ?period=.
  const all = useQuery({ queryKey: qk.commissions(), queryFn: () => api.broker.commissions() });
  const filtered = useQuery({
    queryKey: qk.commissions(period === "all" ? undefined : period),
    queryFn: () => api.broker.commissions(period === "all" ? undefined : period),
  });
  const periods = useMemo(() => [...new Set((all.data?.data ?? []).map((c) => c.occurred_at.slice(0, 7)))].sort().reverse(), [all.data]);
  const data = filtered.data;
  const chart = useMemo(() => {
    const byMonth = new Map<string, { month: string; agent: number; brokerage: number; referral: number }>();
    for (const c of [...(data?.data ?? [])].reverse()) {
      const m = c.occurred_at.slice(0, 7);
      const row = byMonth.get(m) ?? { month: m, agent: 0, brokerage: 0, referral: 0 };
      row.agent += c.agent_cents;
      row.brokerage += c.brokerage_cents;
      row.referral += c.referral_cents;
      byMonth.set(m, row);
    }
    return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [data]);

  return (
    <div data-testid="commissions-page">
      <PageHeader
        eyebrow="Ledger-backed"
        title="Commissions"
        description="Every posting below is a balanced double-entry ledger transaction: cash debited, agent payable and brokerage revenue credited."
        actions={
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-44" aria-label="Filter by period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All periods</SelectItem>
              {periods.map((p) => (
                <SelectItem key={p} value={p}>{formatPeriod(p, "MMMM yyyy")}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {filtered.error ? <ErrorState error={filtered.error} onRetry={() => filtered.refetch()} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!data ? (
          Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard label="Gross commission" value={formatPriceShort(data.totals.gci_cents)} hint={`${data.data.length} postings`} />
            <StatCard label="Paid to agents" value={formatPriceShort(data.totals.agent_cents)} hint="agent payable" />
            <StatCard label="Brokerage revenue" value={formatPriceShort(data.totals.brokerage_cents)} hint="company dollar" />
            <StatCard label="Referral fees" value={formatPriceShort(data.totals.referral_cents)} hint="outbound referrals" />
          </>
        )}
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Split of commission by month</CardTitle>
          <CardDescription>Agent share, brokerage revenue and referrals.</CardDescription>
        </CardHeader>
        <CardContent>
          {!data ? (
            <Skeleton className="h-56 w-full" />
          ) : (
            <>
              <div className="mb-3 flex gap-5 text-xs text-muted-foreground">
                {[["Agent", CHART_COLORS.secondary], ["Brokerage", CHART_COLORS.primary], ["Referral", CHART_COLORS.quaternary]].map(([l, c]) => (
                  <span key={l} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{l}</span>
                ))}
              </div>
              <div className="h-56" role="img" aria-label="Commission split by month">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="month" {...axisProps} tickFormatter={(m: string) => formatPeriod(m, "MMM yy")} />
                    <YAxis {...axisProps} tickFormatter={moneyTick} width={60} />
                    <Tooltip {...tooltipStyle} labelFormatter={(m) => formatPeriod(String(m))} formatter={(v, n) => [formatMoney(Number(v)), String(n)]} />
                    <Bar isAnimationActive={false} dataKey="agent" name="Agent" stackId="s" fill={CHART_COLORS.secondary} maxBarSize={36} />
                    <Bar isAnimationActive={false} dataKey="brokerage" name="Brokerage" stackId="s" fill={CHART_COLORS.primary} maxBarSize={36} />
                    <Bar isAnimationActive={false} dataKey="referral" name="Referral" stackId="s" fill={CHART_COLORS.quaternary} radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6 overflow-hidden">
        {!data ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : data.data.length === 0 ? (
          <EmptyState icon={ReceiptIcon} title="No commissions in this period" className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Closed</TableHead>
                <TableHead>Listing</TableHead>
                <TableHead>Agent</TableHead>
                <TableHead className="text-right">Sale price</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Agent</TableHead>
                <TableHead className="text-right">Brokerage</TableHead>
                <TableHead className="text-right">Referral</TableHead>
                <TableHead>Ledger tx</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((c) => (
                <TableRow key={c.transaction_id}>
                  <TableCell className="tabular text-muted-foreground">{formatDate(c.occurred_at)}</TableCell>
                  <TableCell>
                    <p className="font-medium">{c.listing.title}</p>
                    <p className="text-xs text-muted-foreground">{c.listing.address.neighborhood}</p>
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <UserAvatar name={c.agent.name} src={c.agent.avatar_url} className="size-6" />
                      {c.agent.name}
                    </span>
                  </TableCell>
                  <TableCell className="tabular text-right">{formatMoney(c.price_cents)}</TableCell>
                  <TableCell className="tabular text-right font-medium">{formatMoney(c.total_cents)}</TableCell>
                  <TableCell className="tabular text-right">{formatMoney(c.agent_cents)}</TableCell>
                  <TableCell className="tabular text-right">{formatMoney(c.brokerage_cents)}</TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">{c.referral_cents ? formatMoney(c.referral_cents) : "—"}</TableCell>
                  <TableCell>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.7rem]" title={c.transaction_id}>
                      {c.transaction_id.slice(-12)}
                    </code>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

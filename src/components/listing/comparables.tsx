"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisProps, gridProps, tooltipStyle } from "@/components/charts/chart-theme";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import { formatDate, formatMoney, formatPriceShort } from "@/lib/format";
import { qk } from "@/lib/query-keys";

/** Comparative market analysis: $/sq ft of recent nearby sales vs. this home and the median. */
export function Comparables({ listingId, pricePerSqftCents }: { listingId: string; pricePerSqftCents: number | null }) {
  const q = useQuery({ queryKey: qk.comparables(listingId), queryFn: () => api.listings.comparables(listingId), staleTime: 5 * 60_000 });
  if (q.isPending) return <Skeleton className="h-72 w-full rounded-xl" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const { data, median_price_per_sqft_cents: median } = q.data;
  if (!data.length) return <p className="text-sm text-muted-foreground">No comparable sales within 5 km in the last 24 months.</p>;

  const rows = [
    ...(pricePerSqftCents ? [{ name: "This home", ppsf: pricePerSqftCents, self: true }] : []),
    ...data.map((c) => ({ name: c.listing.title.length > 18 ? `${c.listing.title.slice(0, 17)}…` : c.listing.title, ppsf: c.price_per_sqft_cents, self: false })),
  ];
  const diff = pricePerSqftCents && median ? (pricePerSqftCents - median) / median : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-6 text-sm">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Median $/sq ft (sold)</p>
          <p className="tabular font-serif text-2xl">{formatMoney(median)}</p>
        </div>
        {pricePerSqftCents ? (
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">This home</p>
            <p className="tabular font-serif text-2xl">
              {formatMoney(pricePerSqftCents)}
              {diff !== null ? (
                <span className={`ml-2 align-middle font-sans text-xs ${diff > 0 ? "text-warning" : "text-success"}`}>
                  {diff > 0 ? "+" : ""}
                  {(diff * 100).toFixed(0)}% vs median
                </span>
              ) : null}
            </p>
          </div>
        ) : null}
      </div>
      <div className="h-64" role="img" aria-label="Bar chart comparing price per square foot of this home with recent nearby sales">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" {...axisProps} interval={0} tick={{ ...axisProps.tick, fontSize: 10 }} height={40} />
            <YAxis {...axisProps} tickFormatter={(v: number) => formatPriceShort(v)} width={56} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => [formatMoney(v), "$/sq ft"]} />
            {median !== null ? <ReferenceLine y={median} stroke="var(--gold-strong)" strokeDasharray="4 4" label={{ value: "Median", position: "insideTopRight", fill: "var(--gold-strong)", fontSize: 11 }} /> : null}
            <Bar dataKey="ppsf" radius={[4, 4, 0, 0]} maxBarSize={44}>
              {rows.map((r) => (
                <Cell key={r.name} fill={r.self ? "var(--chart-1)" : "var(--chart-2)"} fillOpacity={r.self ? 1 : 0.75} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">Comparable sales</caption>
          <thead>
            <tr className="border-b text-left text-[0.65rem] uppercase tracking-[0.18em] text-muted-foreground">
              <th className="py-2 font-medium">Residence</th>
              <th className="py-2 text-right font-medium">Sold</th>
              <th className="py-2 text-right font-medium">Price</th>
              <th className="py-2 text-right font-medium">$/sq ft</th>
              <th className="py-2 text-right font-medium">Distance</th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.listing.id} className="border-b last:border-0">
                <td className="py-2.5">
                  <Link href={`/listings/${c.listing.slug}`} className="font-medium underline-offset-4 hover:underline">
                    {c.listing.title}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{c.listing.address.neighborhood}</span>
                </td>
                <td className="tabular py-2.5 text-right text-muted-foreground">{formatDate(c.sold_at, "MMM yyyy")}</td>
                <td className="tabular py-2.5 text-right">{formatPriceShort(c.sold_price_cents)}</td>
                <td className="tabular py-2.5 text-right">{formatMoney(c.price_per_sqft_cents)}</td>
                <td className="tabular py-2.5 text-right text-muted-foreground">{c.distance_km} km</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

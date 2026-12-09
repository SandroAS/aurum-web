"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisProps, gridProps, tooltipStyle } from "@/components/charts/chart-theme";
import type { Neighborhood } from "@/lib/api/types";
import { formatMoney, formatPriceShort } from "@/lib/format";

export function NeighborhoodChart({ data }: { data: Neighborhood[] }) {
  const rows = [...data].sort((a, b) => b.median_price_per_sqft_cents - a.median_price_per_sqft_cents).map((n) => ({ name: n.name, ppsf: n.median_price_per_sqft_cents, dom: n.avg_days_on_market }));
  return (
    <div className="h-80" role="img" aria-label="Median price per square foot by neighborhood">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ left: 20, right: 20 }}>
          <CartesianGrid {...gridProps} horizontal={false} vertical />
          <XAxis type="number" {...axisProps} tickFormatter={(v: number) => formatPriceShort(v)} />
          <YAxis type="category" dataKey="name" {...axisProps} width={120} />
          <Tooltip {...tooltipStyle} formatter={(v: number) => [formatMoney(v), "Median $/sq ft"]} />
          <Bar dataKey="ppsf" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

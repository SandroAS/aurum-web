"use client";

import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { tooltipStyle } from "@/components/charts/chart-theme";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatMoney } from "@/lib/format";
import { calculateMortgage } from "@/lib/mortgage";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

export function MortgageCalculator({ priceCents, taxCentsYearly, hoaCentsMonthly }: { priceCents: number; taxCentsYearly: number | null; hoaCentsMonthly: number | null }) {
  const [down, setDown] = useState(30);
  const [rate, setRate] = useState(6.25);
  const [term, setTerm] = useState(30);
  const price = priceCents / 100;
  const b = useMemo(
    () =>
      calculateMortgage({
        price,
        downPaymentPct: down,
        ratePct: rate,
        termYears: term,
        taxYearly: (taxCentsYearly ?? 0) / 100,
        hoaMonthly: (hoaCentsMonthly ?? 0) / 100,
      }),
    [price, down, rate, term, taxCentsYearly, hoaCentsMonthly],
  );
  const parts = [
    { name: "Principal & interest", value: b.principalAndInterest },
    { name: "Property tax", value: b.tax },
    { name: "Insurance", value: b.insurance },
    { name: "HOA", value: b.hoa },
  ].filter((p) => p.value > 0);
  const $ = (d: number) => formatMoney(Math.round(d * 100));

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_260px]">
      <div className="space-y-6">
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <Label htmlFor="mc-down">Down payment</Label>
            <span className="tabular text-muted-foreground">
              {down}% · {$(b.downPayment)}
            </span>
          </div>
          <Slider id="mc-down" min={10} max={100} step={5} value={[down]} onValueChange={(v) => setDown(v[0] ?? down)} aria-label="Down payment percent" />
        </div>
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <Label htmlFor="mc-rate">Interest rate</Label>
            <span className="tabular text-muted-foreground">{rate.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%</span>
          </div>
          <Slider id="mc-rate" min={3} max={10} step={0.125} value={[rate]} onValueChange={(v) => setRate(v[0] ?? rate)} aria-label="Interest rate" />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium" id="mc-term">
            Loan term
          </p>
          <ToggleGroup type="single" value={String(term)} onValueChange={(v) => v && setTerm(Number(v))} aria-labelledby="mc-term">
            {[15, 20, 30].map((t) => (
              <ToggleGroupItem key={t} value={String(t)} className="px-4">
                {t} yr
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-secondary/60 p-3">
            <dt className="text-xs text-muted-foreground">Loan amount</dt>
            <dd className="tabular font-medium">{$(b.loanAmount)}</dd>
          </div>
          <div className="rounded-lg bg-secondary/60 p-3">
            <dt className="text-xs text-muted-foreground">Total interest</dt>
            <dd className="tabular font-medium">{$(b.totalInterest)}</dd>
          </div>
        </dl>
      </div>
      <div className="flex flex-col items-center">
        <div className="relative h-52 w-52">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={parts} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                {parts.map((p, i) => (
                  <Cell key={p.name} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip {...tooltipStyle} formatter={(v: number) => $(v)} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="tabular font-serif text-2xl">{$(b.totalMonthly)}</span>
            <span className="text-xs text-muted-foreground">per month</span>
          </div>
        </div>
        <ul className="mt-4 w-full space-y-1.5 text-sm">
          {parts.map((p, i) => (
            <li key={p.name} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                {p.name}
              </span>
              <span className="tabular text-muted-foreground">{$(p.value)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

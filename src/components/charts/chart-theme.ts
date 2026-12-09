import { formatPriceShort } from "@/lib/format";

/** Shared Recharts styling so every chart reads as one system in light and dark. */
export const CHART_COLORS = {
  primary: "var(--chart-1)",
  secondary: "var(--chart-2)",
  tertiary: "var(--chart-3)",
  quaternary: "var(--chart-4)",
  quinary: "var(--chart-5)",
  grid: "var(--border)",
  axis: "var(--muted-foreground)",
};
export const SERIES = [CHART_COLORS.primary, CHART_COLORS.secondary, CHART_COLORS.tertiary, CHART_COLORS.quaternary, CHART_COLORS.quinary];

export const axisProps = {
  stroke: CHART_COLORS.axis,
  tick: { fill: "var(--muted-foreground)", fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const gridProps = { stroke: CHART_COLORS.grid, strokeDasharray: "3 3", vertical: false } as const;

export const moneyTick = (cents: number) => formatPriceShort(cents);

export const tooltipStyle = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
    fontSize: 12,
    color: "var(--popover-foreground)",
  },
  labelStyle: { color: "var(--muted-foreground)", marginBottom: 4 },
  cursor: { fill: "var(--accent)", opacity: 0.5 },
} as const;

import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = new Intl.NumberFormat("en-US");

/** $38,500,000 — money is always integer cents in the API. */
export function formatMoney(cents: number | null | undefined, opts: { cents?: boolean } = {}) {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  return (opts.cents ? usd2 : usd0).format(cents / 100);
}

/** $38.5M · $950K · $12,400 — compact price used on pills, cards and charts. */
export function formatPriceShort(cents: number | null | undefined) {
  if (cents === null || cents === undefined) return "Price on request";
  const dollars = cents / 100;
  const abs = Math.abs(dollars);
  if (abs >= 1_000_000_000) return `$${trim(dollars / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `$${trim(dollars / 1_000_000)}M`;
  if (abs >= 10_000) return `$${trim(dollars / 1_000, 0)}K`;
  return usd0.format(dollars);
}
function trim(n: number, digits = 2) {
  const s = n.toFixed(digits);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

export const formatNumber = (n: number | null | undefined) => (n === null || n === undefined ? "—" : num.format(n));
export const formatSqft = (n: number | null | undefined) => (n ? `${num.format(n)} sq ft` : "—");
export const formatAcres = (sqft: number | null | undefined) => (sqft ? `${(sqft / 43_560).toFixed(2)} acres` : "—");
export const formatPercent = (ratio: number | null | undefined, digits = 1) =>
  ratio === null || ratio === undefined ? "—" : `${(ratio * 100).toFixed(digits).replace(/\.0$/, "")}%`;
export const formatBps = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

function toDate(v: string | Date) {
  const d = typeof v === "string" ? parseISO(v) : v;
  return isValid(d) ? d : null;
}
export function formatDate(v: string | Date | null | undefined, pattern = "MMM d, yyyy") {
  if (!v) return "—";
  const d = toDate(v);
  return d ? format(d, pattern) : "—";
}
export const formatDateTime = (v: string | Date | null | undefined) => formatDate(v, "EEE, MMM d · h:mm a");
export const formatTime = (v: string | Date | null | undefined) => formatDate(v, "h:mm a");
export function formatRelative(v: string | Date | null | undefined) {
  if (!v) return "—";
  const d = toDate(v);
  if (!d) return "—";
  const diff = d.getTime() - Date.now();
  const s = formatDistanceToNowStrict(d);
  return diff >= 0 ? `in ${s}` : `${s} ago`;
}
/** "2026-11" → "Nov 2026" */
export function formatPeriod(period: string, pattern = "MMM yyyy") {
  const d = toDate(`${period}-01`);
  return d ? format(d, pattern) : period;
}

export const dollarsToCents = (d: number) => Math.round(d * 100);
export const centsToDollars = (c: number) => c / 100;

export function beds(n: number) {
  return `${n} ${n === 1 ? "bed" : "beds"}`;
}
export function baths(full: number, half = 0) {
  const total = full + half * 0.5;
  return `${total % 1 ? total.toFixed(1) : total} ${total === 1 ? "bath" : "baths"}`;
}

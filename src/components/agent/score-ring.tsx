import { cn } from "@/lib/utils";

/** Small circular score indicator (0–100) used on lead cards. */
export function ScoreRing({ score, size = 36, className }: { score: number; size?: number; className?: string }) {
  const r = (size - 5) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const tone = score >= 85 ? "var(--gold)" : score >= 60 ? "var(--chart-3)" : "var(--muted-foreground)";
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }} aria-label={`Lead score ${score}`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={3} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={3} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <span className="tabular absolute text-[0.65rem] font-semibold">{score}</span>
    </span>
  );
}

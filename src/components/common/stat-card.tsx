import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  trend,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  trend?: { value: string; positive?: boolean };
  className?: string;
}) {
  return (
    <Card className={cn("relative overflow-hidden p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.7rem] font-medium uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
        {Icon ? (
          <span className="flex size-8 items-center justify-center rounded-full bg-gold-soft text-gold-strong">
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <p className="tabular mt-3 font-serif text-3xl leading-none">{value}</p>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        {trend ? <span className={cn("font-medium", trend.positive === false ? "text-destructive" : "text-success")}>{trend.value}</span> : null}
        {hint ? <span>{hint}</span> : null}
      </div>
    </Card>
  );
}

export function StatCardSkeleton() {
  return (
    <Card className="p-5">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-4 h-8 w-32" />
      <Skeleton className="mt-3 h-3 w-20" />
    </Card>
  );
}

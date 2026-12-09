import { CheckIcon, MinusIcon } from "lucide-react";
import type { Milestone } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { MILESTONE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

/** Escrow milestones as a stepper. Horizontal on desktop, vertical on mobile. */
export function MilestoneStepper({ milestones, renderAction, className }: { milestones: Milestone[]; renderAction?: (m: Milestone) => React.ReactNode; className?: string }) {
  const currentIdx = milestones.findIndex((m) => m.status === "PENDING");
  return (
    <ol className={cn("grid gap-4 md:grid-cols-7 md:gap-0", className)} aria-label="Escrow milestones">
      {milestones.map((m, i) => {
        const done = m.status === "DONE";
        const waived = m.status === "WAIVED";
        const current = i === currentIdx;
        return (
          <li key={m.key} className="relative flex gap-3 md:flex-col md:items-center md:text-center" aria-current={current ? "step" : undefined}>
            {i < milestones.length - 1 ? (
              <span aria-hidden className={cn("absolute left-4 top-9 h-[calc(100%-1rem)] w-px md:left-1/2 md:top-4 md:h-px md:w-full", done || waived ? "bg-gold" : "bg-border")} />
            ) : null}
            <span
              className={cn(
                "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                done && "border-gold bg-gold text-ink",
                waived && "border-border bg-muted text-muted-foreground",
                current && "border-gold bg-background text-gold-strong ring-4 ring-gold/20",
                !done && !waived && !current && "border-border bg-background text-muted-foreground",
              )}
            >
              {done ? <CheckIcon className="size-4" /> : waived ? <MinusIcon className="size-4" /> : i + 1}
            </span>
            <div className="min-w-0 md:mt-3 md:px-1">
              <p className={cn("text-sm font-medium", !done && !current && "text-muted-foreground")}>{MILESTONE_LABEL[m.key]}</p>
              <p className="text-xs text-muted-foreground">
                {done ? `Done ${formatDate(m.completed_at, "MMM d")}` : waived ? "Waived" : `Due ${formatDate(m.due_at, "MMM d")}`}
              </p>
              {renderAction ? <div className="mt-2">{renderAction(m)}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

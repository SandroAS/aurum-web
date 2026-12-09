"use client";

import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Multi-select chip group (toggle buttons with aria-pressed). */
export function ChipGroup({ label, options, value, onChange }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-medium">
        {label} <span className="font-normal text-muted-foreground">({value.length})</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                on ? "border-gold bg-gold-soft text-foreground" : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {on ? <CheckIcon className="size-3.5 text-gold-strong" /> : null}
              {o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

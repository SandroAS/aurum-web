"use client";

import { useEffect, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { PropertyType } from "@/lib/api/types";
import { formatPriceShort } from "@/lib/format";
import { PROPERTY_TYPE_LABEL } from "@/lib/labels";
import { PROPERTY_TYPES } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { useSearchState } from "./use-search-state";

export const FEATURE_OPTIONS = [
  "Infinity pool",
  "Ocean view",
  "Private beach",
  "Boat dock",
  "Wine cellar",
  "Home theater",
  "Guest house",
  "Gated",
  "Elevator",
  "Gym",
  "Spa",
  "Tennis court",
  "Rooftop terrace",
  "Ski-in/ski-out",
  "Smart home",
  "Doorman",
  "Fireplace",
  "Private garden",
];

const SALE_MAX = 60_000_000;
const LEASE_MAX = 200_000;

function FilterPill({ label, active, children, className }: { label: React.ReactNode; active?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("h-9 rounded-full", active && "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background")}>
          {label}
          <ChevronDownIcon className="size-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("w-80", className)}>{children}</PopoverContent>
    </Popover>
  );
}

export function PriceFilter({ inline }: { inline?: boolean }) {
  const [s, set] = useSearchState();
  const max = s.kind === "LEASE" ? LEASE_MAX : SALE_MAX;
  const step = s.kind === "LEASE" ? 5_000 : 500_000;
  const [range, setRange] = useState<[number, number]>([s.min_price ?? 0, s.max_price ?? max]);
  useEffect(() => setRange([s.min_price ?? 0, s.max_price ?? max]), [s.min_price, s.max_price, max]);
  const label = s.min_price || s.max_price ? `${s.min_price ? formatPriceShort(s.min_price * 100) : "Any"} – ${s.max_price ? formatPriceShort(s.max_price * 100) : "Any"}` : "Price";
  const body = (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">Price{s.kind === "LEASE" ? " / month" : ""}</span>
        <span className="tabular text-muted-foreground">
          {formatPriceShort(range[0] * 100)} – {range[1] >= max ? `${formatPriceShort(max * 100)}+` : formatPriceShort(range[1] * 100)}
        </span>
      </div>
      <Slider
        min={0}
        max={max}
        step={step}
        value={range}
        onValueChange={(v) => setRange([v[0] ?? 0, v[1] ?? max])}
        onValueCommit={(v) => void set({ min_price: v[0] ? v[0] : null, max_price: v[1] !== undefined && v[1] < max ? v[1] : null })}
        aria-label="Price range"
      />
      <div className="flex flex-wrap gap-1.5">
        {(s.kind === "LEASE" ? [[0, 50_000], [50_000, 100_000], [100_000, 0]] : [[0, 10_000_000], [10_000_000, 25_000_000], [25_000_000, 0]]).map(([a, b]) => (
          <button
            key={`${a}-${b}`}
            type="button"
            className="rounded-full border px-3 py-1 text-xs hover:border-gold"
            onClick={() => void set({ min_price: a || null, max_price: b || null })}
          >
            {a ? formatPriceShort(a * 100) : "Under"}
            {a && b ? " – " : a ? "+" : " "}
            {b ? formatPriceShort(b * 100) : ""}
          </button>
        ))}
      </div>
    </div>
  );
  return inline ? body : <FilterPill label={label} active={!!(s.min_price || s.max_price)}>{body}</FilterPill>;
}

function CountToggle({ value, onChange, label }: { value: number | null; onChange: (n: number | null) => void; label: string }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <ToggleGroup type="single" value={String(value ?? 0)} onValueChange={(v) => onChange(v && v !== "0" ? Number(v) : null)} aria-label={label} className="w-full">
        {[0, 2, 3, 4, 5, 6].map((n) => (
          <ToggleGroupItem key={n} value={String(n)} className="flex-1">
            {n === 0 ? "Any" : `${n}+`}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export function RoomsFilter({ inline }: { inline?: boolean }) {
  const [s, set] = useSearchState();
  const label = s.beds || s.baths ? `${s.beds ? `${s.beds}+ bd` : ""}${s.beds && s.baths ? " · " : ""}${s.baths ? `${s.baths}+ ba` : ""}` : "Beds & baths";
  const body = (
    <div className="space-y-4">
      <CountToggle label="Bedrooms" value={s.beds} onChange={(n) => void set({ beds: n })} />
      <CountToggle label="Bathrooms" value={s.baths} onChange={(n) => void set({ baths: n })} />
    </div>
  );
  return inline ? body : <FilterPill label={label} active={!!(s.beds || s.baths)}>{body}</FilterPill>;
}

export function TypeFilter({ inline }: { inline?: boolean }) {
  const [s, set] = useSearchState();
  const toggle = (t: PropertyType, on: boolean) => void set({ type: on ? [...s.type, t] : s.type.filter((x) => x !== t) });
  const body = (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Property type</legend>
      <div className="grid grid-cols-2 gap-2">
        {PROPERTY_TYPES.map((t) => (
          <Label key={t} htmlFor={`type-${t}${inline ? "-m" : ""}`} className="flex items-center gap-2 rounded-md border p-2 font-normal">
            <Checkbox id={`type-${t}${inline ? "-m" : ""}`} checked={s.type.includes(t)} onCheckedChange={(v) => toggle(t, !!v)} />
            {PROPERTY_TYPE_LABEL[t]}
          </Label>
        ))}
      </div>
    </fieldset>
  );
  return inline ? body : <FilterPill label={s.type.length ? `Type · ${s.type.length}` : "Home type"} active={s.type.length > 0}>{body}</FilterPill>;
}

export function MoreFilter({ inline }: { inline?: boolean }) {
  const [s, set] = useSearchState();
  const toggle = (f: string, on: boolean) => void set({ features: on ? [...s.features, f] : s.features.filter((x) => x !== f) });
  const n = s.features.length + (s.sqft ? 1 : 0);
  const body = (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">Minimum interior</p>
        <ToggleGroup type="single" value={String(s.sqft ?? 0)} onValueChange={(v) => void set({ sqft: v && v !== "0" ? Number(v) : null })} aria-label="Minimum square feet" className="w-full">
          {[0, 3000, 5000, 8000, 12000].map((v) => (
            <ToggleGroupItem key={v} value={String(v)} className="flex-1 text-xs">
              {v ? `${v / 1000}k+` : "Any"}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Features</legend>
        <div className="grid max-h-64 grid-cols-2 gap-x-3 gap-y-2 overflow-y-auto pr-1">
          {FEATURE_OPTIONS.map((f) => {
            const id = `feat-${f.replace(/\W+/g, "-")}${inline ? "-m" : ""}`;
            return (
              <Label key={f} htmlFor={id} className="flex items-center gap-2 text-sm font-normal">
                <Checkbox id={id} checked={s.features.includes(f)} onCheckedChange={(v) => toggle(f, !!v)} />
                {f}
              </Label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
  return inline ? body : <FilterPill label={n ? `More · ${n}` : "More"} active={n > 0} className="w-96">{body}</FilterPill>;
}

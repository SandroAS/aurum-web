"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "lucide-react";
import { searchHref } from "@/lib/search-params";
import { cn } from "@/lib/utils";

const PLACES = ["Beverly Hills", "Bel Air", "Malibu", "Star Island", "Coral Gables", "Tribeca", "Upper East Side", "Aspen"];

/** Glass search bar in the hero — routes to /search with nuqs-compatible params. */
export function HeroSearch({ className }: { className?: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<"SALE" | "LEASE">("SALE");
  const [q, setQ] = useState("");
  const [neighborhood, setNeighborhood] = useState("");

  return (
    <form
      role="search"
      aria-label="Search homes"
      onSubmit={(e) => {
        e.preventDefault();
        const match = PLACES.find((p) => p.toLowerCase() === q.trim().toLowerCase());
        router.push(
          searchHref({
            kind,
            q: match ? null : q.trim() || null,
            neighborhood: (match ?? neighborhood) || null,
          }),
        );
      }}
      className={cn("w-full max-w-3xl rounded-2xl border border-white/25 bg-white/10 p-2 text-white shadow-2xl backdrop-blur-xl", className)}
    >
      <div className="flex gap-1 px-2 pb-2 pt-1" role="radiogroup" aria-label="Listing type">
        {(["SALE", "LEASE"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              "rounded-full px-4 py-1 text-[0.7rem] uppercase tracking-[0.22em] transition-colors",
              kind === k ? "bg-white text-ink" : "text-white/80 hover:text-white",
            )}
          >
            {k === "SALE" ? "Buy" : "Lease"}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="flex flex-1 items-center gap-3 rounded-xl bg-white/95 px-4 text-ink">
          <SearchIcon className="size-4 shrink-0 text-ink/50" aria-hidden />
          <span className="sr-only">City, neighborhood or keyword</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            list="hero-places"
            placeholder="City, neighborhood, or “ocean view”"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-ink/45"
          />
          <datalist id="hero-places">
            {PLACES.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="sr-only" htmlFor="hero-neighborhood">
          Neighborhood
        </label>
        <select
          id="hero-neighborhood"
          value={neighborhood}
          onChange={(e) => setNeighborhood(e.target.value)}
          className="h-12 rounded-xl bg-white/95 px-4 text-sm text-ink outline-none sm:w-48"
        >
          <option value="">All destinations</option>
          {PLACES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button type="submit" className="h-12 rounded-xl bg-gold px-7 text-sm font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-gold-strong hover:text-ivory">
          Search
        </button>
      </div>
    </form>
  );
}

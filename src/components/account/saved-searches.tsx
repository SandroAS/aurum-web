"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon, BellOffIcon, SearchIcon, Trash2Icon, ZapIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { ListingQuery, SavedSearch } from "@/lib/api/types";
import { formatDate, formatPriceShort } from "@/lib/format";
import { PROPERTY_TYPE_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { fromListingQuery, searchHref } from "@/lib/search-params";
import { ListSkeleton } from "./bits";

function describe(f: ListingQuery) {
  const parts: string[] = [];
  if (f.neighborhood) parts.push(f.neighborhood);
  else if (f.city) parts.push(f.city);
  if (f.q) parts.push(`“${f.q}”`);
  if (f.property_type?.length) parts.push(f.property_type.map((t) => PROPERTY_TYPE_LABEL[t]).join(" / "));
  if (f.min_price || f.max_price) parts.push(`${f.min_price ? formatPriceShort(f.min_price) : "Any"} – ${f.max_price ? formatPriceShort(f.max_price) : "Any"}`);
  if (f.min_beds) parts.push(`${f.min_beds}+ beds`);
  if (f.min_baths) parts.push(`${f.min_baths}+ baths`);
  for (const feat of f.features ?? []) parts.push(feat);
  return parts;
}

const FREQ = {
  INSTANT: { label: "Instant alerts", icon: ZapIcon },
  DAILY: { label: "Daily digest", icon: BellIcon },
  OFF: { label: "Alerts off", icon: BellOffIcon },
} as const;

export function SavedSearches() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.savedSearches, queryFn: () => api.me.savedSearches() });
  const del = useMutation({
    mutationFn: (id: string) => api.me.deleteSavedSearch(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.savedSearches });
      const prev = qc.getQueryData(qk.savedSearches);
      qc.setQueryData(qk.savedSearches, (old: { data: SavedSearch[]; next_cursor: string | null } | undefined) =>
        old ? { ...old, data: old.data.filter((s) => s.id !== id) } : old,
      );
      return { prev };
    },
    onError: (e, _id, ctx) => {
      qc.setQueryData(qk.savedSearches, ctx?.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: () => toast.success("Saved search deleted"),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.savedSearches }),
  });
  const items = q.data?.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Alerts" title="Saved searches" description="We watch the market for you and alert you the moment a matching home lists — including private exclusives you're approved for." />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? (
        <ListSkeleton />
      ) : items.length === 0 && !q.isError ? (
        <EmptyState
          icon={SearchIcon}
          title="No saved searches"
          description="Set your filters on the search page and choose “Save search” to get alerts."
          action={
            <Button asChild>
              <Link href="/search">Start a search</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((s) => {
            const F = FREQ[s.alert_frequency];
            return (
              <li key={s.id}>
                <Card className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-xl">{s.name}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">Saved {formatDate(s.created_at)}</p>
                    </div>
                    {s.new_matches ? <Badge variant="gold">{s.new_matches} new</Badge> : null}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {describe(s.filters).map((p) => (
                      <span key={p} className="rounded-full border bg-muted/50 px-2.5 py-1 text-xs">
                        {p}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <F.icon className="size-3.5" aria-hidden /> {F.label}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete saved search ${s.name}`}
                        onClick={() => del.mutate(s.id)}
                        disabled={del.isPending && del.variables === s.id}
                      >
                        <Trash2Icon />
                      </Button>
                      <Button asChild size="sm">
                        <Link href={searchHref(fromListingQuery(s.filters))}>Run search</Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

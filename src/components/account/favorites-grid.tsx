"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { HeartIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { ListingCard, ListingCardSkeleton } from "@/components/listing/listing-card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/browser";
import { formatPriceShort } from "@/lib/format";
import { qk } from "@/lib/query-keys";

export function FavoritesGrid() {
  const q = useQuery({ queryKey: qk.favorites, queryFn: () => api.me.favorites() });
  const items = (q.data?.data ?? []).filter((l) => "title" in l);
  const total = items.reduce((s, l) => s + (l.price_cents ?? 0), 0);
  return (
    <div>
      <PageHeader
        eyebrow="Your collection"
        title="Favorites"
        description={items.length ? `${items.length} saved homes · ${formatPriceShort(total)} in combined list value` : "Homes you save appear here, with price changes surfaced first."}
        actions={
          <Button asChild variant="outline">
            <Link href="/search">Discover more</Link>
          </Button>
        }
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 && !q.isError ? (
        <EmptyState
          icon={HeartIcon}
          title="No favorites yet"
          description="Tap the heart on any home to keep it here and get notified about price changes."
          action={
            <Button asChild>
              <Link href="/search">Browse homes</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      )}
    </div>
  );
}

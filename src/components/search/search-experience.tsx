"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ListIcon, Loader2Icon, MapIcon, SearchXIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ListingCard, ListingCardSkeleton } from "@/components/listing/listing-card";
import { MapErrorBoundary } from "@/components/map/map-error-boundary";
import { MapSkeleton } from "@/components/map/map-fallback";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api/browser";
import type { ListingSort } from "@/lib/api/types";
import { formatNumber } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { countActiveFilters, SORT_LABEL, SORTS, toListingQuery } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { MoreFilter, PriceFilter, RoomsFilter, TypeFilter } from "./filter-controls";
import { SaveSearchButton } from "./save-search-button";
import { listingsInfiniteKey, PAGE_SIZE } from "./keys";
import { useSearchState } from "./use-search-state";

const SearchMap = dynamic(() => import("@/components/map/search-map"), { ssr: false, loading: () => <MapSkeleton className="h-full" /> });


export function SearchExperience() {
  const [state, set] = useSearchState();
  const query = useMemo(() => toListingQuery(state), [state]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [searchAsMove, setSearchAsMove] = useState(state.bbox.length === 4);

  const list = useInfiniteQuery({
    queryKey: listingsInfiniteKey(query),
    queryFn: ({ pageParam }) => api.listings.search({ ...query, limit: PAGE_SIZE, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    placeholderData: keepPreviousData,
  });
  const map = useQuery({ queryKey: qk.mapPoints(query), queryFn: () => api.listings.map(query), placeholderData: keepPreviousData });

  const listings = list.data?.pages.flatMap((p) => p.data) ?? [];
  const total = list.data?.pages[0]?.total ?? listings.length;
  const activeCount = countActiveFilters(state);
  const place = state.neighborhood ?? state.city ?? (state.q ? `“${state.q}”` : null);

  const clearAll = () =>
    void set({ q: null, type: [], min_price: null, max_price: null, beds: null, baths: null, sqft: null, city: null, neighborhood: null, features: [], bbox: [] });

  return (
    <div className="pt-16 md:pt-20">
      {/* filter bar */}
      <div className="sticky top-16 z-30 border-b bg-background/95 backdrop-blur-md md:top-20">
        <div className="flex items-center gap-2 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
          <ToggleGroup type="single" value={state.kind} onValueChange={(v) => v && void set({ kind: v as "SALE" | "LEASE", min_price: null, max_price: null })} aria-label="Buy or lease">
            <ToggleGroupItem value="SALE">Buy</ToggleGroupItem>
            <ToggleGroupItem value="LEASE">Lease</ToggleGroupItem>
          </ToggleGroup>
          <div className="hidden items-center gap-2 md:flex">
            <PriceFilter />
            <RoomsFilter />
            <TypeFilter />
            <MoreFilter />
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 rounded-full md:hidden">
                <SlidersHorizontalIcon /> Filters{activeCount ? ` · ${activeCount}` : ""}
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="p-0">
              <SheetHeader className="p-5 pb-0">
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>Results update as you choose.</SheetDescription>
              </SheetHeader>
              <div className="space-y-6 overflow-y-auto p-5">
                <PriceFilter inline />
                <RoomsFilter inline />
                <TypeFilter inline />
                <MoreFilter inline />
              </div>
              <div className="sticky bottom-0 flex gap-2 border-t bg-card p-4">
                <Button variant="ghost" onClick={clearAll} className="flex-1">
                  Clear
                </Button>
                <SheetTrigger asChild>
                  <Button className="flex-1">Show {formatNumber(total)} homes</Button>
                </SheetTrigger>
              </div>
            </SheetContent>
          </Sheet>
          {activeCount ? (
            <Button variant="ghost" size="sm" onClick={clearAll} className="hidden shrink-0 md:inline-flex">
              <XIcon /> Clear
            </Button>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Label htmlFor="sort" className="sr-only">
              Sort
            </Label>
            <Select value={state.sort} onValueChange={(v) => void set({ sort: v as ListingSort })}>
              <SelectTrigger id="sort" className="h-9 w-36 rounded-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {SORTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {SORT_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SaveSearchButton query={query} className="h-9 rounded-full" />
          </div>
        </div>
      </div>

      <div className="lg:grid lg:h-[calc(100dvh-5rem-61px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* results */}
        <section
          aria-label="Search results"
          className={cn("min-w-0 px-4 py-6 sm:px-6 lg:overflow-y-auto lg:px-8", mobileView === "map" && "hidden lg:block")}
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="font-serif text-3xl md:text-4xl">{place ? `${place.replace(/^“|”$/g, "")}` : state.kind === "LEASE" ? "Luxury leases" : "Homes for sale"}</h1>
              <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
                {list.isPending ? "Searching…" : `${formatNumber(total)} ${total === 1 ? "residence" : "residences"}`}
                {state.bbox.length === 4 ? " in this map area" : ""}
                {list.isFetching && !list.isPending ? <Loader2Icon className="ml-2 inline size-3.5 animate-spin" aria-label="Updating" /> : null}
              </p>
            </div>
          </div>

          {list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : list.isPending ? (
            <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <ListingCardSkeleton key={i} />
              ))}
            </div>
          ) : listings.length === 0 ? (
            <EmptyState
              icon={SearchXIcon}
              title="No residences match — yet"
              description="Try widening your price range or removing a filter. Save this search and we'll tell you the moment something arrives."
              action={
                <Button variant="outline" onClick={clearAll}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <ul data-testid="search-results" className={cn("grid gap-x-5 gap-y-10 sm:grid-cols-2 transition-opacity", list.isPlaceholderData && "opacity-60")}>
                {listings.map((l, i) => (
                  <li key={l.id} className={cn("rounded-xl transition-shadow", hovered === l.id && "ring-2 ring-gold/60 ring-offset-4 ring-offset-background")}>
                    <ListingCard listing={l} priority={i < 2} sizes="(min-width:1024px) 25vw, (min-width:640px) 50vw, 100vw" onHover={setHovered} />
                  </li>
                ))}
              </ul>
              <div className="mt-10 flex flex-col items-center gap-2 pb-6">
                <p className="text-xs text-muted-foreground">
                  Showing {listings.length} of {formatNumber(total)}
                </p>
                {list.hasNextPage ? (
                  <Button variant="outline" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                    {list.isFetchingNextPage ? <Loader2Icon className="animate-spin" /> : null}
                    Show more residences
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </section>

        {/* map */}
        <section
          aria-label="Map of results"
          data-testid="search-map"
          className={cn("relative h-[calc(100dvh-8rem-61px)] lg:h-full", mobileView === "list" && "hidden lg:block")}
        >
          <MapErrorBoundary className="h-full">
            <SearchMap
              points={map.data?.data ?? []}
              hoveredId={hovered}
              onHover={setHovered}
              bbox={state.bbox}
              searchAsMove={searchAsMove}
              onBoundsChange={(b) => void set({ bbox: b.map((n) => +n.toFixed(5)) })}
            />
          </MapErrorBoundary>
          <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-full border bg-card/95 px-3 py-1.5 text-sm shadow-md backdrop-blur">
            <Switch
              id="search-as-move"
              checked={searchAsMove}
              onCheckedChange={(v) => {
                setSearchAsMove(v);
                if (!v) void set({ bbox: [] });
              }}
              className="scale-90"
            />
            <Label htmlFor="search-as-move" className="cursor-pointer text-xs font-medium">
              Search as I move the map
            </Label>
          </div>
        </section>
      </div>

      {/* mobile list/map toggle */}
      <div className="fixed inset-x-0 bottom-5 z-30 flex justify-center lg:hidden">
        <Button onClick={() => setMobileView((v) => (v === "list" ? "map" : "list"))} className="rounded-full shadow-xl" size="lg">
          {mobileView === "list" ? (
            <>
              <MapIcon /> Map
            </>
          ) : (
            <>
              <ListIcon /> List
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

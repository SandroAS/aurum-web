import type { Metadata } from "next";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { listingsInfiniteKey, PAGE_SIZE } from "@/components/search/keys";
import { SearchExperience } from "@/components/search/search-experience";
import { publicApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { loadSearchParams, toListingQuery } from "@/lib/search-params";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const s = loadSearchParams(await searchParams);
  const where = s.neighborhood ?? s.city;
  const what = s.kind === "LEASE" ? "Luxury homes for lease" : "Luxury homes for sale";
  return {
    title: where ? `${what} in ${where}` : what,
    description: `Browse ${where ? `${where} ` : ""}estates, penthouses and villas presented by Aurum — with live map search and private exclusives.`,
    alternates: { canonical: where ? `/search?neighborhood=${encodeURIComponent(where)}` : "/search" },
  };
}

export default async function SearchPage({ searchParams }: Props) {
  const state = loadSearchParams(await searchParams);
  const query = toListingQuery(state);
  const qc = getServerQueryClient();
  // SSR the first page (anonymous + cached) so results are in the HTML; the client takes over.
  await qc.prefetchInfiniteQuery({
    queryKey: listingsInfiniteKey(query),
    queryFn: ({ pageParam }: { pageParam: string | undefined }) => publicApi(30).listings.search({ ...query, limit: PAGE_SIZE, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: { next_cursor: string | null }) => last.next_cursor ?? undefined,
  });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <Suspense>
        <SearchExperience />
      </Suspense>
    </HydrationBoundary>
  );
}

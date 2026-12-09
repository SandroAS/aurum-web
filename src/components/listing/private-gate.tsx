"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api/browser";
import type { Listing } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";
import { ListingDetail } from "./listing-detail";
import { PrivateTeaser } from "./private-teaser";

/**
 * The page is cached anonymously (teaser). For signed-in users we re-fetch
 * their personalised view: approved buyers and staff get the full listing,
 * everyone else sees their access-request state.
 */
export function PrivateGate({ initial }: { initial: Listing }) {
  const { data: user } = useSession();
  const q = useQuery({ queryKey: qk.listing(initial.slug), queryFn: () => api.listings.get(initial.slug), enabled: !!user, staleTime: 0 });
  const listing = (user && q.data) || initial;
  const teaser = listing.teaser || listing.price_cents === null;
  return teaser ? <PrivateTeaser listing={listing} /> : <ListingDetail listing={listing} />;
}

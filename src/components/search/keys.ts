import type { ListingQuery } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";

/** Shared by the server prefetch and the client infinite query (must hash identically). */
export const PAGE_SIZE = 24;
export const listingsInfiniteKey = (q: ListingQuery) => [...qk.listings(q), "infinite"] as const;

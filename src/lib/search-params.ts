import {
  createLoader,
  createSerializer,
  parseAsArrayOf,
  parseAsFloat,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import type { ListingQuery, ListingSort, PropertyType } from "@/lib/api/types";

export const PROPERTY_TYPES = ["SINGLE_FAMILY", "CONDO", "PENTHOUSE", "ESTATE", "VILLA", "TOWNHOUSE", "LAND"] as const satisfies readonly PropertyType[];
export const SORTS = ["newest", "price_desc", "price_asc", "price_per_sqft", "sqft_desc"] as const satisfies readonly ListingSort[];
export const SORT_LABEL: Record<ListingSort, string> = {
  newest: "Newest",
  price_desc: "Price · high to low",
  price_asc: "Price · low to high",
  price_per_sqft: "Price per sq ft",
  sqft_desc: "Largest",
};

/**
 * URL contract for /search. Human-friendly keys and dollar amounts in the
 * URL (shareable, SEO-able); converted to the API's cents in `toListingQuery`.
 * Shared by server components (loader) and client components (useQueryStates).
 */
export const searchParsers = {
  q: parseAsString,
  kind: parseAsStringLiteral(["SALE", "LEASE"] as const).withDefault("SALE"),
  type: parseAsArrayOf(parseAsStringLiteral(PROPERTY_TYPES)).withDefault([]),
  min_price: parseAsInteger,
  max_price: parseAsInteger,
  beds: parseAsInteger,
  baths: parseAsInteger,
  sqft: parseAsInteger,
  city: parseAsString,
  neighborhood: parseAsString,
  features: parseAsArrayOf(parseAsString).withDefault([]),
  sort: parseAsStringLiteral(SORTS).withDefault("newest"),
  /** minLng,minLat,maxLng,maxLat — set by "search as I move the map" */
  bbox: parseAsArrayOf(parseAsFloat).withDefault([]),
};

export type SearchState = {
  q: string | null;
  kind: "SALE" | "LEASE";
  type: PropertyType[];
  min_price: number | null;
  max_price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  city: string | null;
  neighborhood: string | null;
  features: string[];
  sort: ListingSort;
  bbox: number[];
};

export const loadSearchParams = createLoader(searchParsers);
export const serializeSearch = createSerializer(searchParsers);

/** URL state → API query (dollars → cents, arrays, bbox string). */
export function toListingQuery(s: Partial<SearchState>): ListingQuery {
  const q: ListingQuery = {};
  if (s.q) q.q = s.q;
  if (s.kind) q.kind = s.kind;
  if (s.type?.length) q.property_type = s.type;
  if (s.min_price) q.min_price = s.min_price * 100;
  if (s.max_price) q.max_price = s.max_price * 100;
  if (s.beds) q.min_beds = s.beds;
  if (s.baths) q.min_baths = s.baths;
  if (s.sqft) q.min_sqft = s.sqft;
  if (s.city) q.city = s.city;
  if (s.neighborhood) q.neighborhood = s.neighborhood;
  if (s.features?.length) q.features = s.features;
  if (s.sort && s.sort !== "newest") q.sort = s.sort;
  if (s.bbox?.length === 4) q.bbox = s.bbox.map((n) => n.toFixed(5)).join(",");
  return q;
}

/** API query (e.g. a saved search's filters) → URL state, the inverse of toListingQuery. */
export function fromListingQuery(q: ListingQuery): Partial<SearchState> {
  return {
    q: q.q ?? null,
    kind: q.kind ?? "SALE",
    type: q.property_type ?? [],
    min_price: q.min_price ? Math.round(q.min_price / 100) : null,
    max_price: q.max_price ? Math.round(q.max_price / 100) : null,
    beds: q.min_beds ?? null,
    baths: q.min_baths ?? null,
    sqft: q.min_sqft ?? null,
    city: q.city ?? null,
    neighborhood: q.neighborhood ?? null,
    features: q.features ?? [],
    sort: q.sort ?? "newest",
    bbox: q.bbox ? q.bbox.split(",").map(Number) : [],
  };
}

/** Number of active filters (excluding sort/kind/bbox) — drives the "Filters (3)" badge. */
export function countActiveFilters(s: Partial<SearchState>) {
  return [s.q, s.min_price, s.max_price, s.beds, s.baths, s.sqft, s.city, s.neighborhood].filter(Boolean).length + (s.type?.length ?? 0) + (s.features?.length ?? 0);
}

export const searchHref = (s: Partial<SearchState>) => serializeSearch("/search", s);

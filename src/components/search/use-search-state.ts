"use client";

import { useQueryStates } from "nuqs";
import { searchParsers } from "@/lib/search-params";

/** URL-synced search filters (shallow routing; the client re-queries). */
export function useSearchState() {
  return useQueryStates(searchParsers, { history: "replace", scroll: false });
}

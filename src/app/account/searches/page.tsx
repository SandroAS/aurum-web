import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { SavedSearches } from "@/components/account/saved-searches";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Saved searches" };

export default async function Page() {
  const state = await prefetch([[qk.savedSearches, (a) => a.me.savedSearches()]]);
  return (
    <HydrationBoundary state={state}>
      <SavedSearches />
    </HydrationBoundary>
  );
}

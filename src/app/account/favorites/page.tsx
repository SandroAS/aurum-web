import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { FavoritesGrid } from "@/components/account/favorites-grid";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Favorites" };

export default async function Page() {
  const state = await prefetch([[qk.favorites, (a) => a.me.favorites()]]);
  return (
    <HydrationBoundary state={state}>
      <FavoritesGrid />
    </HydrationBoundary>
  );
}

import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { DealsList } from "@/components/account/deals-list";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Deals & escrow" };

export default async function Page() {
  const state = await prefetch([[qk.myDeals, (a) => a.me.deals()]]);
  return (
    <HydrationBoundary state={state}>
      <DealsList />
    </HydrationBoundary>
  );
}

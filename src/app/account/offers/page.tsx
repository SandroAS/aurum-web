import type { Metadata } from "next";
import { Suspense } from "react";
import { HydrationBoundary } from "@tanstack/react-query";
import { OffersView } from "@/components/account/offers-view";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Offers" };

export default async function Page() {
  const state = await prefetch([[qk.myOffers, (a) => a.me.offers()]]);
  return (
    <HydrationBoundary state={state}>
      <Suspense>
        <OffersView />
      </Suspense>
    </HydrationBoundary>
  );
}

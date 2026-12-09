import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { OffersInbox } from "@/components/agent/offers-inbox";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Offers" };

export default async function OffersPage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await qc.prefetchQuery({ queryKey: qk.agentOffers, queryFn: () => api.agent.offers() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <OffersInbox />
    </HydrationBoundary>
  );
}

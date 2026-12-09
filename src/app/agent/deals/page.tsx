import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { DealsBoard } from "@/components/agent/deals-board";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Deals" };

export default async function DealsPage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await qc.prefetchQuery({ queryKey: qk.agentDeals, queryFn: () => api.agent.deals() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <DealsBoard />
    </HydrationBoundary>
  );
}

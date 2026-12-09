import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { ListingsTable } from "@/components/agent/listings-table";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "My listings" };

export default async function AgentListingsPage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await qc.prefetchQuery({ queryKey: qk.agentListings(), queryFn: () => api.agent.listings() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <ListingsTable />
    </HydrationBoundary>
  );
}

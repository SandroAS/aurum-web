import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AgentsRoster } from "@/components/broker/agents-roster";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Agents" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.brokerAgents, queryFn: () => api.broker.agents() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <AgentsRoster />
    </HydrationBoundary>
  );
}

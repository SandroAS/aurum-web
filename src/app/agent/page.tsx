import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { AgentDashboard } from "@/components/agent/dashboard";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Agent dashboard" };

export default async function AgentDashboardPage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await Promise.all([
    qc.prefetchQuery({ queryKey: qk.agentDashboard, queryFn: () => api.agent.dashboard() }),
    qc.prefetchQuery({ queryKey: qk.agentListings(), queryFn: () => api.agent.listings() }),
  ]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <AgentDashboard />
    </HydrationBoundary>
  );
}

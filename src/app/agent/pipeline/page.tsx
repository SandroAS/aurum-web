import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { PipelineBoard } from "@/components/agent/pipeline-board";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await Promise.all([
    qc.prefetchQuery({ queryKey: qk.pipeline, queryFn: () => api.agent.pipeline() }),
    qc.prefetchQuery({ queryKey: qk.agentListings(), queryFn: () => api.agent.listings() }),
  ]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <PipelineBoard />
    </HydrationBoundary>
  );
}

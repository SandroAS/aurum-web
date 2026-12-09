import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { ShowingsBoard } from "@/components/agent/showings-board";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Showings" };

export default async function ShowingsPage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await qc.prefetchQuery({ queryKey: qk.agentShowings, queryFn: () => api.agent.showings() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <ShowingsBoard />
    </HydrationBoundary>
  );
}

import type { Metadata } from "next";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { AccessQueue } from "@/components/agent/access-queue";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Private access" };

export default async function PrivateAccessPage() {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await qc.prefetchQuery({ queryKey: qk.privateAccess, queryFn: () => api.agent.privateAccess() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <AccessQueue />
    </HydrationBoundary>
  );
}

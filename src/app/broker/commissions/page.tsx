import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { Commissions } from "@/components/broker/commissions";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Commissions" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.commissions(), queryFn: () => api.broker.commissions() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <Commissions />
    </HydrationBoundary>
  );
}

import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { BrokerOverview } from "@/components/broker/broker-overview";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Brokerage overview" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.brokerOverview, queryFn: () => api.broker.overview() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <BrokerOverview />
    </HydrationBoundary>
  );
}

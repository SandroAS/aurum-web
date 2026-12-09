import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { Integrations } from "@/components/broker/integrations";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Integrations" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.webhookEndpoints, queryFn: () => api.integrations.endpoints() }), qc.prefetchQuery({ queryKey: qk.webhookDeliveries(), queryFn: () => api.integrations.deliveries() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <Integrations />
    </HydrationBoundary>
  );
}

import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { PmOverview } from "@/components/manage/pm-overview";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Property management" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.pmOverview, queryFn: () => api.pm.overview() }), qc.prefetchQuery({ queryKey: qk.pmProperties, queryFn: () => api.pm.properties() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <PmOverview />
    </HydrationBoundary>
  );
}

import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { LeasesTable } from "@/components/manage/leases";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Leases" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.pmLeases, queryFn: () => api.pm.leases() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <LeasesTable />
    </HydrationBoundary>
  );
}

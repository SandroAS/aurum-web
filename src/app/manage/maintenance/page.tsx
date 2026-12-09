import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { MaintenanceBoard } from "@/components/manage/maintenance-board";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Maintenance" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.pmMaintenance, queryFn: () => api.pm.maintenance() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <MaintenanceBoard />
    </HydrationBoundary>
  );
}

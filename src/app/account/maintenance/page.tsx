import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { MaintenanceView } from "@/components/account/maintenance-view";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Maintenance" };

export default async function Page() {
  const state = await prefetch([
    [qk.myLeases, (a) => a.me.leases()],
    [qk.myMaintenance, (a) => a.me.maintenance()],
  ]);
  return (
    <HydrationBoundary state={state}>
      <MaintenanceView />
    </HydrationBoundary>
  );
}

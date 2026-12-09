import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { RentView } from "@/components/account/rent-view";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Lease & rent" };

export default async function Page() {
  const state = await prefetch([
    [qk.myLeases, (a) => a.me.leases()],
    [qk.myInvoices, (a) => a.me.rentInvoices()],
  ]);
  return (
    <HydrationBoundary state={state}>
      <RentView />
    </HydrationBoundary>
  );
}

import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { LedgerExplorer } from "@/components/ledger/ledger-explorer";
import { serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Ledger" };

export default async function Page() {
  const api = await serverApi();
  const qc = getServerQueryClient();
  await Promise.all([qc.prefetchQuery({ queryKey: qk.ledgerAccounts, queryFn: () => api.ledger.accounts() })]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <LedgerExplorer />
    </HydrationBoundary>
  );
}

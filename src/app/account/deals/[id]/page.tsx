import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { DealTracker } from "@/components/account/deal-tracker";
import { orNull, serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Escrow tracker" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const api = await serverApi();
  const deal = await orNull(api.deals.get(id));
  if (!deal) notFound();
  const qc = getServerQueryClient();
  qc.setQueryData(qk.deal(id), deal);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <DealTracker id={id} />
    </HydrationBoundary>
  );
}

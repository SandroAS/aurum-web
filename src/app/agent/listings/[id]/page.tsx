import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { ListingEditor } from "@/components/agent/listing-editor";
import { orNull, serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; step?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const api = await serverApi();
  const listing = await orNull(api.listings.get(id));
  if (!listing) notFound();
  const qc = getServerQueryClient();
  qc.setQueryData(qk.listing(id), listing);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <ListingEditor listingId={id} initialTab={sp.tab === "insights" ? "insights" : "edit"} initialStep={Number(sp.step ?? 0) || 0} />
    </HydrationBoundary>
  );
}

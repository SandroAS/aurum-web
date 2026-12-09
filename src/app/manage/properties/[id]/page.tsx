import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { PropertyDetail } from "@/components/manage/property-detail";
import { orNull, serverApi } from "@/lib/api/server";
import { getServerQueryClient } from "@/lib/query/server";
import { qk } from "@/lib/query-keys";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const api = await serverApi();
  const p = await orNull(api.pm.property(id));
  return { title: p?.name ?? "Property" };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const api = await serverApi();
  const property = await orNull(api.pm.property(id));
  if (!property) notFound();
  const qc = getServerQueryClient();
  qc.setQueryData([...qk.pmProperties, id], property);
  await qc.prefetchQuery({ queryKey: qk.pmLeases, queryFn: () => api.pm.leases() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <PropertyDetail id={id} />
    </HydrationBoundary>
  );
}

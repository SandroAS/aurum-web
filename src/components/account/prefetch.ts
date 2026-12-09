import "server-only";
import { dehydrate, type QueryKey } from "@tanstack/react-query";
import { serverApi } from "@/lib/api/server";
import type { AurumClient } from "@/lib/api/client";
import { getServerQueryClient } from "@/lib/query/server";

/** Prefetch several queries in parallel on the server and return dehydrated state. */
export async function prefetch(entries: [QueryKey, (api: AurumClient) => Promise<unknown>][]) {
  const qc = getServerQueryClient();
  const api = await serverApi();
  await Promise.all(entries.map(([queryKey, fn]) => qc.prefetchQuery({ queryKey, queryFn: () => fn(api) })));
  return dehydrate(qc);
}

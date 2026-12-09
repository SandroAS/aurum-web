import "server-only";
import { cache } from "react";
import { QueryClient } from "@tanstack/react-query";

/**
 * Per-request QueryClient for server components. Pages prefetch with
 * `serverApi()` and pass `dehydrate(qc)` to a <HydrationBoundary>, so client
 * islands render instantly with data and take over with TanStack Query.
 */
export const getServerQueryClient = cache(
  () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } }),
);

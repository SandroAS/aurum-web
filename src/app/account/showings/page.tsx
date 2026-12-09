import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { ShowingsTimeline } from "@/components/account/showings-timeline";
import { prefetch } from "@/components/account/prefetch";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Showings" };

export default async function Page() {
  const state = await prefetch([[qk.myShowings, (a) => a.me.showings()]]);
  return (
    <HydrationBoundary state={state}>
      <ShowingsTimeline />
    </HydrationBoundary>
  );
}

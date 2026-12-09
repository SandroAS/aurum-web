import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { INBOX_KEY } from "@/components/account/keys";
import { NotificationsList } from "@/components/account/notifications-list";
import { prefetch } from "@/components/account/prefetch";

export const metadata: Metadata = { title: "Notifications" };

export default async function Page() {
  const state = await prefetch([[INBOX_KEY, (a) => a.me.notifications()]]);
  return (
    <HydrationBoundary state={state}>
      <NotificationsList />
    </HydrationBoundary>
  );
}

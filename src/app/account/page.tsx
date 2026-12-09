import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { AccountDashboard } from "@/components/account/dashboard";
import { DASH_NOTIF_KEY } from "@/components/account/keys";
import { prefetch } from "@/components/account/prefetch";
import { getSessionHint } from "@/lib/api/server";
import { qk } from "@/lib/query-keys";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AccountPage() {
  const [user, state] = await Promise.all([
    getSessionHint(),
    prefetch([
      [qk.favorites, (a) => a.me.favorites()],
      [qk.myShowings, (a) => a.me.showings()],
      [qk.myOffers, (a) => a.me.offers()],
      [qk.myDeals, (a) => a.me.deals()],
      [qk.myLeases, (a) => a.me.leases()],
      [qk.myInvoices, (a) => a.me.rentInvoices()],
      [qk.myMaintenance, (a) => a.me.maintenance()],
      [DASH_NOTIF_KEY, (a) => a.me.notifications()],
      [qk.listings({ sort: "newest", limit: 3 }), (a) => a.listings.search({ sort: "newest", limit: 3 })],
    ]),
  ]);
  return (
    <HydrationBoundary state={state}>
      <AccountDashboard firstName={user?.name.split(" ")[0] ?? "there"} />
    </HydrationBoundary>
  );
}

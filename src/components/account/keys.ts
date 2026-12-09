import { qk } from "@/lib/query-keys";

/**
 * Account-local query keys. The header NotificationBell uses `qk.notifications` and
 * mounts before the page's <HydrationBoundary>, so pages use child keys (still
 * prefix-invalidated by `qk.notifications`) to keep SSR and hydration in sync.
 */
export const DASH_NOTIF_KEY = [...qk.notifications, "dashboard"] as const;
export const INBOX_KEY = [...qk.notifications, "inbox"] as const;

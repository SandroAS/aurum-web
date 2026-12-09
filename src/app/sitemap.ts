import type { MetadataRoute } from "next";
import { publicApi } from "@/lib/api/server";
import { SITE_URL } from "@/lib/env";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const api = publicApi(3600);
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = ["", "/search", "/search?kind=LEASE", "/neighborhoods", "/agents"].map((p) => ({
    url: `${SITE_URL}${p}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: p === "" ? 1 : 0.8,
  }));
  // Tolerate API downtime: a sitemap with static routes beats a 500.
  const [listings, agents] = await Promise.all([
    api.listings.search({ limit: 100, status: ["ACTIVE", "COMING_SOON", "UNDER_CONTRACT", "SOLD"] }).then((r) => r.data).catch(() => []),
    api.catalog.agents().catch(() => []),
  ]);
  return [
    ...staticRoutes,
    ...listings
      .filter((l) => l.visibility === "PUBLIC")
      .map((l) => ({ url: `${SITE_URL}/listings/${l.slug}`, lastModified: new Date(l.updated_at), changeFrequency: "weekly" as const, priority: l.status === "ACTIVE" ? 0.9 : 0.5 })),
    ...agents.map((a) => ({ url: `${SITE_URL}/agents/${a.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}

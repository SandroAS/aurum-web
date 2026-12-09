import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { NeighborhoodChart } from "@/components/site/neighborhood-chart";
import { Reveal } from "@/components/site/reveal";
import { publicApi } from "@/lib/api/server";
import type { Neighborhood } from "@/lib/api/types";
import { formatMoney, formatPriceShort } from "@/lib/format";
import { searchHref } from "@/lib/search-params";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Neighborhoods & market data",
  description: "Median prices, price per square foot and days on market for the world's most coveted addresses — Beverly Hills, Bel Air, Malibu, Star Island, Tribeca, Aspen and more.",
  alternates: { canonical: "/neighborhoods" },
};

export default async function NeighborhoodsPage() {
  const hoods = await publicApi(300)
    .catalog.neighborhoods()
    .catch(() => [] as Neighborhood[]);
  const sorted = [...hoods].sort((a, b) => b.median_price_cents - a.median_price_cents);
  return (
    <div className="container-page pb-10 pt-32 md:pt-40">
      <header className="max-w-3xl">
        <p className="eyebrow">Market intelligence</p>
        <h1 className="mt-4 font-serif text-5xl leading-[1.02] md:text-7xl">Where the market lives</h1>
        <p className="mt-6 text-lg text-muted-foreground">Medians drawn from Aurum&apos;s active inventory and sales from the last 24 months, refreshed continuously.</p>
      </header>
      {sorted.length === 0 ? (
        <EmptyState title="Market data is updating" description="Please check back in a moment." className="mt-12" />
      ) : (
        <>
          <section className="mt-14 rounded-xl border bg-card p-6 md:p-8" aria-labelledby="ppsf-title">
            <h2 id="ppsf-title" className="font-serif text-2xl">
              Median price per square foot
            </h2>
            <p className="mb-6 text-sm text-muted-foreground">Higher is denser value — waterfront and prime-urban addresses lead.</p>
            <NeighborhoodChart data={sorted} />
          </section>
          <ul className="mt-14 grid gap-8 md:grid-cols-2">
            {sorted.map((n, i) => (
              <Reveal as="li" key={n.name} delay={(i % 2) * 0.08}>
                <Link href={searchHref({ neighborhood: n.name })} className="group block overflow-hidden rounded-xl border bg-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                  <div className="relative aspect-[16/8] overflow-hidden bg-muted">
                    {n.cover_url ? <Image src={n.cover_url} alt={`${n.name}, ${n.city}`} fill sizes="(min-width:768px) 45vw, 100vw" className="object-cover transition duration-700 group-hover:scale-[1.03]" /> : null}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <div className="absolute bottom-4 left-5 text-white">
                      <p className="text-[0.65rem] uppercase tracking-[0.25em] text-white/70">{n.city}</p>
                      <h2 className="font-serif text-4xl">{n.name}</h2>
                    </div>
                    <ArrowUpRightIcon className="absolute right-5 top-5 size-5 text-white opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                  <dl className="grid grid-cols-4 divide-x text-center">
                    {[
                      ["Median", formatPriceShort(n.median_price_cents)],
                      ["$/sq ft", formatMoney(n.median_price_per_sqft_cents)],
                      ["Avg DOM", String(n.avg_days_on_market)],
                      ["Active", String(n.listings_count)],
                    ].map(([k, v]) => (
                      <div key={k} className="px-2 py-4">
                        <dt className="text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">{k}</dt>
                        <dd className="tabular mt-1 font-serif text-lg md:text-xl">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Link>
              </Reveal>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

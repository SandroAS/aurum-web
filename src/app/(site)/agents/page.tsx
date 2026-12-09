import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon, StarIcon } from "lucide-react";
import { Reveal } from "@/components/site/reveal";
import { EmptyState } from "@/components/common/empty-state";
import { publicApi } from "@/lib/api/server";
import type { AgentPublic } from "@/lib/api/types";
import { formatPriceShort } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Our advisors",
  description: "Meet the Aurum Estates advisors — specialists in Beverly Hills, Malibu, Miami, New York and Aspen luxury real estate.",
  alternates: { canonical: "/agents" },
};

export default async function AgentsPage() {
  const agents = await publicApi(300)
    .catalog.agents()
    .catch(() => [] as AgentPublic[]);
  const total = agents.reduce((s, a) => s + a.sales_volume_cents, 0);
  return (
    <div className="container-page pb-10 pt-32 md:pt-40">
      <header className="grid gap-8 border-b pb-14 md:grid-cols-[1.3fr_1fr] md:items-end">
        <div>
          <p className="eyebrow">The partnership</p>
          <h1 className="mt-4 font-serif text-5xl leading-[1.02] md:text-7xl">Advisors, not salespeople.</h1>
        </div>
        <div className="space-y-4 text-muted-foreground">
          <p>
            Each Aurum advisor is a specialist in a handful of addresses — and a confidant to the families who live there. Together they have closed{" "}
            <span className="font-medium text-foreground">{formatPriceShort(total)}</span> in residential sales.
          </p>
        </div>
      </header>
      {agents.length === 0 ? (
        <EmptyState title="Our advisors will be back shortly" description="We couldn't load the roster. Please try again in a moment." className="mt-12" />
      ) : (
        <ul className="mt-14 grid gap-x-8 gap-y-16 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((a, i) => (
            <Reveal as="li" key={a.slug} delay={(i % 3) * 0.08}>
              <Link href={`/agents/${a.slug}`} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
                  {a.photo_url ? (
                    <Image src={a.photo_url} alt={`Portrait of ${a.name}`} fill sizes="(min-width:1280px) 30vw, (min-width:768px) 45vw, 100vw" className="object-cover grayscale-[30%] transition duration-700 group-hover:scale-[1.03] group-hover:grayscale-0" />
                  ) : null}
                  <span className="absolute right-4 top-4 flex size-10 items-center justify-center rounded-full bg-card/90 opacity-0 transition-opacity group-hover:opacity-100">
                    <ArrowUpRightIcon className="size-4" />
                  </span>
                </div>
                <div className="mt-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-3xl">{a.name}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{a.title}</p>
                  </div>
                  <p className="flex shrink-0 items-center gap-1 text-sm">
                    <StarIcon className="size-3.5 fill-gold text-gold" aria-hidden />
                    <span className="tabular">{a.rating.toFixed(2)}</span>
                    <span className="sr-only">rating</span>
                  </p>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Career sales</dt>
                    <dd className="tabular font-serif text-xl">{formatPriceShort(a.sales_volume_cents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Transactions</dt>
                    <dd className="tabular font-serif text-xl">{a.deals_closed}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs uppercase tracking-[0.18em] text-gold-strong">{a.specialties.join(" · ")}</p>
              </Link>
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}

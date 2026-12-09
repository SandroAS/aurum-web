import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, ArrowUpRightIcon, LockIcon } from "lucide-react";
import { HeroSearch } from "@/components/site/hero-search";
import { Reveal } from "@/components/site/reveal";
import { SectionHeading } from "@/components/common/section-heading";
import { ListingCard } from "@/components/listing/listing-card";
import { Button } from "@/components/ui/button";
import { publicApi } from "@/lib/api/server";
import type { AgentPublic, Listing, Neighborhood } from "@/lib/api/types";
import { formatNumber, formatPriceShort, formatSqft } from "@/lib/format";
import { searchHref } from "@/lib/search-params";

export const revalidate = 60;

const FALLBACK_HERO = "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=2400&q=80";

const COLLECTIONS = [
  { name: "Beverly Hills", label: "Beverly Hills", region: "Los Angeles", img: "1613490493576-7fde63acd811", blurb: "Gated estates on the Flats and in the hills" },
  { name: "Malibu", label: "Malibu", region: "California coast", img: "1506953823976-52e1fdc0149a", blurb: "Twenty-one miles of private sand" },
  { name: "Star Island", label: "Miami", region: "Star Island · Biscayne Bay", img: "1506966953602-c20cc11f75e3", blurb: "Deep-water villas behind a single gate" },
  { name: "Tribeca", label: "Tribeca", region: "New York", img: "1496442226666-8d4d0e62e6e9", blurb: "Cast-iron lofts and sky-high penthouses" },
  { name: "Aspen", label: "Aspen", region: "Colorado", img: "1551524559-8af4e6624178", blurb: "Ski-in/ski-out lodges under the Elk Range" },
] as const;

const JOURNAL = [
  { kicker: "Market report", title: "Why $20M+ inventory is moving faster in Malibu than Manhattan", img: "1600596542815-ffad4c1539a9", read: "6 min read" },
  { kicker: "Architecture", title: "The return of the glass pavilion: inside Bel Air's newest modern", img: "1600607687939-ce8a6c25118c", read: "9 min read" },
  { kicker: "Living", title: "Après-ski, reimagined: the Aspen chalets designed for summer too", img: "1482192505345-5655af888cc4", read: "5 min read" },
];

const u = (id: string, w = 1400) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

async function load() {
  const api = publicApi(120);
  const [listings, neighborhoods, agents] = await Promise.all([
    api.listings.search({ sort: "price_desc", limit: 48 }).catch(() => ({ data: [] as Listing[], next_cursor: null })),
    api.catalog.neighborhoods().catch(() => [] as Neighborhood[]),
    api.catalog.agents().catch(() => [] as AgentPublic[]),
  ]);
  return { listings: listings.data, neighborhoods, agents };
}

export default async function HomePage() {
  const { listings, neighborhoods, agents } = await load();
  const publicSale = listings.filter((l) => l.visibility === "PUBLIC" && l.kind === "SALE" && l.status === "ACTIVE");
  const hero = publicSale[0];
  const featured = publicSale.slice(1, 7);
  const privates = listings.filter((l) => l.visibility === "PRIVATE_EXCLUSIVE");
  const activeValue = listings.reduce((s, l) => s + (l.kind === "SALE" ? (l.price_cents ?? 0) : 0), 0);
  const marketRows = [...neighborhoods].sort((a, b) => b.median_price_cents - a.median_price_cents);

  return (
    <>
      {/* ------------------------------------------------------------ hero */}
      <section data-testid="home-hero" className="relative isolate flex min-h-[100svh] items-end overflow-hidden bg-ink text-white">
        <Image
          src={hero?.media[0]?.url ?? FALLBACK_HERO}
          alt={hero ? `${hero.title}, ${hero.address.neighborhood}` : "A modern estate at dusk"}
          fill
          priority
          sizes="100vw"
          className="-z-10 animate-ken-burns object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-black/40" />
        <div className="container-page pb-14 pt-32 md:pb-20">
          <div className="max-w-4xl animate-fade-up">
            <p className="eyebrow text-gold">{hero ? `Featured estate · ${hero.address.neighborhood}` : "The collection"}</p>
            <h1 className="mt-5 font-serif text-[2.6rem] leading-[1.02] sm:text-6xl md:text-7xl lg:text-[5.5rem]">
              Extraordinary homes,
              <br />
              <em className="font-normal text-gold">told beautifully.</em>
            </h1>
            {hero ? (
              <Link
                href={`/listings/${hero.slug}`}
                className="group mt-7 inline-flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-white/30 pb-2 text-sm text-white/85 transition-colors hover:border-gold hover:text-white"
              >
                <span className="font-serif text-xl text-white">{hero.title}</span>
                <span className="tabular">
                  {formatPriceShort(hero.price_cents)} · {hero.beds} beds · {formatSqft(hero.interior_sqft)}
                </span>
                <ArrowUpRightIcon className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            ) : null}
          </div>
          <HeroSearch className="mt-10 animate-fade-up [animation-delay:200ms]" />
        </div>
      </section>

      {/* ------------------------------------------------------------ stats strip */}
      <section aria-label="Aurum at a glance" className="border-b bg-card">
        <dl className="container-page grid grid-cols-2 divide-x divide-border md:grid-cols-4">
          {[
            ["Active inventory", formatPriceShort(activeValue)],
            ["Destinations", formatNumber(neighborhoods.length || 8)],
            ["Residences", formatNumber(listings.length)],
            ["Private exclusives", formatNumber(privates.length)],
          ].map(([k, v], i) => (
            <div key={k} className={`px-4 py-8 text-center md:py-10 ${i > 1 ? "border-t md:border-t-0" : ""}`}>
              <dt className="text-[0.7rem] uppercase tracking-[0.24em] text-muted-foreground">{k}</dt>
              <dd className="tabular mt-2 font-serif text-3xl md:text-4xl">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ------------------------------------------------------------ collections */}
      <section className="container-page py-20 md:py-28" aria-labelledby="collections-title">
        <Reveal>
          <SectionHeading
            eyebrow="Curated collections"
            title="Five addresses that define the market"
            description="From the canyons of Beverly Hills to the powder of Aspen — explore where the world's most remarkable homes are changing hands."
          />
        </Reveal>
        <ul className="grid auto-rows-[220px] grid-cols-1 gap-4 sm:grid-cols-2 md:auto-rows-[260px] lg:grid-cols-6">
          {COLLECTIONS.map((c, i) => {
            const stats = neighborhoods.find((n) => n.name === c.name);
            const span = ["lg:col-span-3 lg:row-span-2", "lg:col-span-3", "lg:col-span-3", "lg:col-span-3", "lg:col-span-3"][i];
            return (
              <Reveal as="li" key={c.name} delay={i * 0.06} className={`${span} ${i === 0 ? "sm:col-span-2 sm:row-span-2" : ""}`}>
                <Link
                  href={searchHref({ neighborhood: c.name })}
                  className="group relative flex h-full overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  <Image src={stats?.cover_url ?? u(c.img)} alt={`${c.label} — ${c.blurb}`} fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover transition-transform duration-[1.4s] ease-out group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                  <div className="relative mt-auto flex w-full items-end justify-between gap-4 p-6 text-white">
                    <div>
                      <p className="text-[0.65rem] uppercase tracking-[0.25em] text-white/70">{c.region}</p>
                      <h3 className={`mt-1 font-serif ${i === 0 ? "text-4xl md:text-5xl" : "text-3xl"}`}>{c.label}</h3>
                      <p className="mt-1 text-sm text-white/75">{c.blurb}</p>
                    </div>
                    {stats ? (
                      <div className="hidden shrink-0 text-right text-xs text-white/80 sm:block">
                        <p className="tabular font-serif text-xl text-white">{formatPriceShort(stats.median_price_cents)}</p>
                        <p>median · {stats.listings_count} active</p>
                      </div>
                    ) : null}
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </ul>
      </section>

      {/* ------------------------------------------------------------ featured */}
      {featured.length ? (
        <section className="border-y bg-secondary/40 py-20 md:py-28" aria-labelledby="featured-title">
          <div className="container-page">
            <Reveal>
              <SectionHeading
                eyebrow="New to market"
                title="The Collection"
                description="Hand-selected residences, photographed and presented by Aurum's editorial team."
                action={
                  <Button asChild variant="outline">
                    <Link href="/search">
                      View all residences <ArrowRightIcon />
                    </Link>
                  </Button>
                }
              />
            </Reveal>
            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((l, i) => (
                <Reveal key={l.id} delay={(i % 3) * 0.08}>
                  <ListingCard listing={l} />
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------------ private exclusives */}
      <section className="relative overflow-hidden bg-ink py-20 text-ivory md:py-28" aria-labelledby="private-title">
        <div className="container-page grid items-center gap-12 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <p className="eyebrow text-gold">
              <LockIcon className="mr-2 inline size-3" aria-hidden />
              Private exclusives
            </p>
            <h2 id="private-title" className="mt-4 font-serif text-4xl leading-[1.08] md:text-6xl">
              Some homes are never <em className="text-gold">advertised.</em>
            </h2>
            <p className="mt-6 max-w-md text-ivory/70">
              Off-market residences shared only with verified buyers. Request access, sign a mutual NDA, and your advisor will open the doors — quietly.
            </p>
            <Button asChild variant="gold" size="lg" className="mt-8">
              <Link href={privates[0] ? `/listings/${privates[0].slug}` : "/search"}>Request private access</Link>
            </Button>
          </Reveal>
          <ul className="grid gap-4 sm:grid-cols-3">
            {privates.slice(0, 3).map((p, i) => (
              <Reveal as="li" key={p.id} delay={i * 0.1} className={i === 1 ? "sm:translate-y-10" : ""}>
                <Link href={`/listings/${p.slug}`} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-xl">
                    {p.media[0] ? <Image src={p.media[0].url} alt="" fill sizes="(min-width:640px) 22vw, 100vw" className="scale-110 object-cover blur-lg transition duration-700 group-hover:blur-md" /> : null}
                    <div className="absolute inset-0 bg-black/40" />
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
                      <span className="flex size-11 items-center justify-center rounded-full border border-gold/60 text-gold">
                        <LockIcon className="size-4" />
                      </span>
                      <span className="text-[0.65rem] uppercase tracking-[0.25em] text-ivory/80">By invitation</span>
                    </div>
                  </div>
                  <p className="mt-3 text-[0.65rem] uppercase tracking-[0.22em] text-ivory/50">{p.address.neighborhood}</p>
                  <p className="font-serif text-lg leading-snug">{p.title.replace(/^Private Exclusive · /, "")}</p>
                </Link>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------ market */}
      {marketRows.length ? (
        <section className="container-page py-20 md:py-28" aria-labelledby="market-title">
          <Reveal>
            <SectionHeading
              eyebrow="Market intelligence"
              title="The luxury index"
              description="Live medians across Aurum's markets, drawn from active and recently sold residences."
              action={
                <Button asChild variant="outline">
                  <Link href="/neighborhoods">
                    All neighborhoods <ArrowRightIcon />
                  </Link>
                </Button>
              }
            />
          </Reveal>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <caption className="sr-only">Median prices by neighborhood</caption>
              <thead>
                <tr className="border-b text-[0.65rem] uppercase tracking-[0.22em] text-muted-foreground">
                  <th className="py-3 font-medium">Neighborhood</th>
                  <th className="py-3 text-right font-medium">Median price</th>
                  <th className="py-3 text-right font-medium">Per sq ft</th>
                  <th className="py-3 text-right font-medium">Days on market</th>
                  <th className="py-3 text-right font-medium">Active</th>
                </tr>
              </thead>
              <tbody>
                {marketRows.map((n) => (
                  <tr key={n.name} className="group border-b transition-colors hover:bg-accent/40">
                    <td className="py-4">
                      <Link href={searchHref({ neighborhood: n.name })} className="font-serif text-xl underline-offset-4 group-hover:underline">
                        {n.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted-foreground">{n.city}</span>
                    </td>
                    <td className="tabular py-4 text-right font-serif text-xl">{formatPriceShort(n.median_price_cents)}</td>
                    <td className="tabular py-4 text-right">{formatPriceShort(n.median_price_per_sqft_cents)}</td>
                    <td className="tabular py-4 text-right">{n.avg_days_on_market}</td>
                    <td className="tabular py-4 text-right">{n.listings_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------------ advisors */}
      {agents.length ? (
        <section className="border-y bg-secondary/40 py-20 md:py-28" aria-labelledby="advisors-title">
          <div className="container-page">
            <Reveal>
              <SectionHeading eyebrow="Our advisors" title="Discretion, data and taste" description="A small partnership of advisors with billions in closed sales and a single standard of service." />
            </Reveal>
            <ul className="grid gap-8 md:grid-cols-3">
              {agents.map((a, i) => (
                <Reveal as="li" key={a.slug} delay={i * 0.08}>
                  <Link href={`/agents/${a.slug}`} className="group block">
                    <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
                      {a.photo_url ? <Image src={a.photo_url} alt={`Portrait of ${a.name ?? "advisor"}`} fill sizes="(min-width:768px) 30vw, 100vw" className="object-cover grayscale-[35%] transition duration-700 group-hover:scale-[1.03] group-hover:grayscale-0" /> : null}
                    </div>
                    <p className="mt-4 font-serif text-2xl">{a.name}</p>
                    <p className="text-sm text-muted-foreground">{a.title}</p>
                    <p className="tabular mt-2 text-xs uppercase tracking-[0.18em] text-gold-strong">
                      {formatPriceShort(a.sales_volume_cents)} sold · {a.deals_closed} transactions
                    </p>
                  </Link>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------------ journal */}
      <section className="container-page py-20 md:py-28" aria-labelledby="journal-title">
        <Reveal>
          <SectionHeading eyebrow="The Aurum Journal" title="Stories from inside the world's great homes" />
        </Reveal>
        <div className="grid gap-10 md:grid-cols-3">
          {JOURNAL.map((j, i) => (
            <Reveal key={j.title} delay={i * 0.08}>
              <article className="group">
                <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-muted">
                  <Image src={u(j.img, 1000)} alt="" fill sizes="(min-width:768px) 30vw, 100vw" className="object-cover transition duration-700 group-hover:scale-[1.03]" />
                </div>
                <p className="eyebrow mt-5">{j.kicker}</p>
                <h3 className="mt-2 font-serif text-2xl leading-snug">{j.title}</h3>
                <p className="mt-2 text-xs text-muted-foreground">{j.read}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LanguagesIcon, MailIcon, PhoneIcon, StarIcon } from "lucide-react";
import { ListingCard } from "@/components/listing/listing-card";
import { Reveal } from "@/components/site/reveal";
import { Button } from "@/components/ui/button";
import { orNull, publicApi } from "@/lib/api/server";
import { formatPriceShort } from "@/lib/format";

export const revalidate = 300;

/** Rendered on first request, then cached and revalidated (ISR) — no build-time dependency on the API. */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}
type Props = { params: Promise<{ slug: string }> };

const getAgent = cache((slug: string) => orNull(publicApi(300).catalog.agent(slug)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getAgent((await params).slug);
  if (!a) return { title: "Advisor not found" };
  return {
    title: `${a.name} — ${a.title}`,
    description: a.bio.slice(0, 160),
    alternates: { canonical: `/agents/${a.slug}` },
    openGraph: { title: a.name ?? "Aurum advisor", description: a.title, images: a.photo_url ? [a.photo_url] : undefined, type: "profile" },
  };
}

export default async function AgentPage({ params }: Props) {
  const agent = await getAgent((await params).slug);
  if (!agent) notFound();
  const active = agent.listings.filter((l) => l.status !== "SOLD");
  const sold = agent.listings.filter((l) => l.status === "SOLD");
  const ld = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name: agent.name,
    jobTitle: agent.title,
    image: agent.photo_url,
    telephone: agent.phone,
    email: agent.email,
    worksFor: { "@type": "Organization", name: "Aurum Estates" },
    aggregateRating: { "@type": "AggregateRating", ratingValue: agent.rating, bestRating: 5, ratingCount: agent.deals_closed },
  };
  return (
    <div className="pt-16 md:pt-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <section className="bg-ink text-ivory">
        <div className="container-page grid gap-10 py-14 md:grid-cols-[minmax(0,420px)_1fr] md:items-center md:py-20">
          <div className="relative aspect-[4/5] overflow-hidden rounded-xl">
            {agent.photo_url ? <Image src={agent.photo_url} alt={`Portrait of ${agent.name}`} fill priority sizes="(min-width:768px) 420px, 100vw" className="object-cover" /> : null}
          </div>
          <div>
            <p className="eyebrow text-gold">Aurum Estates</p>
            <h1 className="mt-4 font-serif text-5xl leading-[1.02] md:text-7xl">{agent.name}</h1>
            <p className="mt-3 text-lg text-ivory/70">{agent.title}</p>
            <dl className="mt-10 grid max-w-xl grid-cols-3 gap-6 border-t border-ivory/15 pt-6">
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.22em] text-ivory/50">Career sales</dt>
                <dd className="tabular mt-1 font-serif text-3xl">{formatPriceShort(agent.sales_volume_cents)}</dd>
              </div>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.22em] text-ivory/50">Transactions</dt>
                <dd className="tabular mt-1 font-serif text-3xl">{agent.deals_closed}</dd>
              </div>
              <div>
                <dt className="text-[0.65rem] uppercase tracking-[0.22em] text-ivory/50">Client rating</dt>
                <dd className="tabular mt-1 flex items-center gap-1 font-serif text-3xl">
                  {agent.rating.toFixed(2)} <StarIcon className="size-4 fill-gold text-gold" aria-hidden />
                </dd>
              </div>
            </dl>
            <div className="mt-8 flex flex-wrap gap-3">
              {agent.phone ? (
                <Button asChild variant="gold">
                  <a href={`tel:${agent.phone.replace(/[^+\d]/g, "")}`}>
                    <PhoneIcon /> {agent.phone}
                  </a>
                </Button>
              ) : null}
              {agent.email ? (
                <Button asChild variant="glass">
                  <a href={`mailto:${agent.email}`}>
                    <MailIcon /> Email {agent.name?.split(" ")[0]}
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-12 py-16 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="eyebrow">Biography</p>
          <p className="mt-4 font-serif text-2xl leading-relaxed md:text-3xl">{agent.bio}</p>
        </div>
        <dl className="space-y-6 text-sm">
          <div>
            <dt className="text-[0.7rem] uppercase tracking-[0.22em] text-muted-foreground">Specialties</dt>
            <dd className="mt-2 flex flex-wrap gap-2">
              {agent.specialties.map((s) => (
                <span key={s} className="rounded-full border px-3 py-1">
                  {s}
                </span>
              ))}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-2 text-[0.7rem] uppercase tracking-[0.22em] text-muted-foreground">
              <LanguagesIcon className="size-3.5" /> Languages
            </dt>
            <dd className="mt-2">{agent.languages.join(", ")}</dd>
          </div>
          <div>
            <dt className="text-[0.7rem] uppercase tracking-[0.22em] text-muted-foreground">License</dt>
            <dd className="mt-2">{agent.license_number}</dd>
          </div>
        </dl>
      </div>

      {active.length ? (
        <section className="container-page border-t py-16" aria-labelledby="active-title">
          <h2 id="active-title" className="mb-10 font-serif text-3xl md:text-4xl">
            Current listings <span className="text-muted-foreground">· {active.length}</span>
          </h2>
          <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((l, i) => (
              <Reveal key={l.id} delay={(i % 3) * 0.06}>
                <ListingCard listing={l} />
              </Reveal>
            ))}
          </div>
        </section>
      ) : null}
      {sold.length ? (
        <section className="container-page border-t py-16" aria-labelledby="sold-title">
          <h2 id="sold-title" className="mb-10 font-serif text-3xl md:text-4xl">
            Recently sold <span className="text-muted-foreground">· {sold.length}</span>
          </h2>
          <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {sold.map((l) => (
              <ListingCard key={l.id} listing={l} sizes="(min-width:1024px) 22vw, 50vw" />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

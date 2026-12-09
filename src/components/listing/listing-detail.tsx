import Image from "next/image";
import Link from "next/link";
import { BathIcon, BedDoubleIcon, CalendarDaysIcon, CarFrontIcon, ChevronRightIcon, LockOpenIcon, MailIcon, PhoneIcon, RulerIcon, TreesIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Listing } from "@/lib/api/types";
import { baths, formatAcres, formatDate, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { LISTING_STATUS, PROPERTY_TYPE_LABEL } from "@/lib/labels";
import { Comparables } from "./comparables";
import { Gallery } from "./gallery";
import { InquiryForm } from "./inquiry-form";
import { ListingActions } from "./listing-actions";
import { ListingMap } from "./listing-map";
import { MortgageCalculator } from "./mortgage-calculator";

function Section({ id, eyebrow, title, children }: { id?: string; eyebrow?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="scroll-mt-28 border-t py-10 first:border-t-0 first:pt-0">
      {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
      <h2 id={id ? `${id}-title` : undefined} className="mb-6 font-serif text-2xl md:text-3xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Full listing presentation. Server-renderable (SEO) but free of server-only
 * imports, so the private-exclusive gate can also render it client-side once
 * a buyer's access is approved.
 */
export function ListingDetail({ listing }: { listing: Listing }) {
  const status = LISTING_STATUS[listing.status];
  const facts = [
    { icon: BedDoubleIcon, label: "Bedrooms", value: formatNumber(listing.beds) },
    { icon: BathIcon, label: "Bathrooms", value: baths(listing.baths, listing.half_baths).replace(/ baths?/, "") },
    { icon: RulerIcon, label: "Interior", value: `${formatNumber(listing.interior_sqft)} sq ft` },
    { icon: TreesIcon, label: "Lot", value: listing.lot_sqft ? formatAcres(listing.lot_sqft) : "—" },
    { icon: CalendarDaysIcon, label: "Built", value: listing.year_built ? String(listing.year_built) : "—" },
    { icon: CarFrontIcon, label: "Parking", value: listing.parking ? `${listing.parking} cars` : "—" },
  ];
  const details: [string, string][] = [
    ["Property type", PROPERTY_TYPE_LABEL[listing.property_type]],
    ["Status", status.label],
    ["Days on market", listing.days_on_market ? formatNumber(listing.days_on_market) : "New"],
    ["Price / sq ft", formatMoney(listing.price_per_sqft_cents)],
    ["Property tax", listing.tax_cents_yearly ? `${formatMoney(listing.tax_cents_yearly)} / yr` : "—"],
    ["HOA", listing.hoa_cents_monthly ? `${formatMoney(listing.hoa_cents_monthly)} / mo` : "None"],
    ["Listed", formatDate(listing.listed_at)],
    ["MLS #", listing.mls_id ?? "—"],
  ];
  const agentFirst = listing.agent.name.split(" ")[0] ?? listing.agent.name;
  const openHouses = listing.open_houses.filter((o) => new Date(o.ends_at).getTime() > Date.now());

  return (
    <article className="pb-24 pt-20 md:pt-24 lg:pb-0">
      <div className="container-page">
        <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Link href="/search" className="hover:text-foreground">
            Search
          </Link>
          <ChevronRightIcon className="size-3" />
          <Link href={`/search?neighborhood=${encodeURIComponent(listing.address.neighborhood)}`} className="hover:text-foreground">
            {listing.address.neighborhood}
          </Link>
          <ChevronRightIcon className="size-3" />
          <span aria-current="page" className="text-foreground">
            {listing.title}
          </span>
        </nav>
        <Gallery media={listing.media} title={listing.title} />

        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <header className="pb-10">
              <div className="mb-4 flex flex-wrap gap-2">
                <Badge variant={status.tone}>{status.label}</Badge>
                {listing.visibility === "PRIVATE_EXCLUSIVE" ? (
                  <Badge variant="gold">
                    <LockOpenIcon /> Private exclusive · access granted
                  </Badge>
                ) : null}
                {listing.kind === "LEASE" ? <Badge variant="outline">For lease</Badge> : null}
              </div>
              <p className="eyebrow">
                {listing.address.neighborhood} · {listing.address.city}, {listing.address.state}
              </p>
              <h1 className="mt-3 font-serif text-4xl leading-[1.05] md:text-6xl">{listing.title.replace(/^Private Exclusive · /, "")}</h1>
              <p className="mt-4 text-lg text-muted-foreground md:text-xl">{listing.headline}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {listing.address.line1}, {listing.address.city}, {listing.address.state} {listing.address.zip}
              </p>
              <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-6">
                {facts.map((f) => (
                  <div key={f.label} className="bg-card p-4">
                    <f.icon className="mb-2 size-4 text-gold-strong" aria-hidden />
                    <dt className="text-[0.65rem] uppercase tracking-[0.18em] text-muted-foreground">{f.label}</dt>
                    <dd className="tabular mt-0.5 font-serif text-lg">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </header>

            <Section id="about" eyebrow="The residence" title="About this home">
              <div className="space-y-4 text-[1.05rem] leading-relaxed text-foreground/85 first-letter:float-left first-letter:mr-2 first-letter:font-serif first-letter:text-6xl first-letter:leading-[0.85] first-letter:text-gold-strong">
                {listing.description.split(/\n\n+/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
              <dl className="mt-8 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {details.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-dashed pb-2 text-sm">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="tabular text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Section>

            {listing.features.length || listing.amenities.length || listing.views.length ? (
              <Section id="features" eyebrow="Details" title="Features & amenities">
                <div className="grid gap-8 sm:grid-cols-3">
                  {(
                    [
                      ["Features", listing.features],
                      ["Amenities", listing.amenities],
                      ["Views", listing.views],
                    ] as const
                  ).map(([title, items]) =>
                    items.length ? (
                      <div key={title}>
                        <h3 className="mb-3 text-[0.7rem] font-sans uppercase tracking-[0.22em] text-muted-foreground">{title}</h3>
                        <ul className="space-y-2 text-sm">
                          {items.map((x) => (
                            <li key={x} className="flex items-center gap-2">
                              <span className="size-1 rounded-full bg-gold" aria-hidden /> {x}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null,
                  )}
                </div>
              </Section>
            ) : null}

            {openHouses.length ? (
              <Section id="open-houses" eyebrow="Visit" title="Open houses">
                <ul className="grid gap-3 sm:grid-cols-2">
                  {openHouses.map((o) => (
                    <li key={o.id} className="flex items-center gap-4 rounded-xl border p-4">
                      <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-lg bg-secondary">
                        <span className="text-[0.6rem] uppercase tracking-wider text-muted-foreground">{formatDate(o.starts_at, "MMM")}</span>
                        <span className="font-serif text-2xl leading-none">{formatDate(o.starts_at, "d")}</span>
                      </div>
                      <div>
                        <p className="font-medium">{formatDate(o.starts_at, "EEEE")}</p>
                        <p className="tabular text-sm text-muted-foreground">
                          {formatTime(o.starts_at)} – {formatTime(o.ends_at)}
                        </p>
                        {o.private ? (
                          <Badge variant="gold" className="mt-1">
                            By appointment
                          </Badge>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            <Section id="location" eyebrow="Neighborhood" title={`Location · ${listing.address.neighborhood}`}>
              {listing.location ? <ListingMap location={listing.location} label={listing.title} /> : null}
            </Section>

            {listing.kind === "SALE" && listing.price_cents ? (
              <Section id="mortgage" eyebrow="Affordability" title="Mortgage calculator">
                <MortgageCalculator priceCents={listing.price_cents} taxCentsYearly={listing.tax_cents_yearly} hoaCentsMonthly={listing.hoa_cents_monthly} />
              </Section>
            ) : null}

            {listing.kind === "SALE" ? (
              <Section id="comparables" eyebrow="Market analysis" title="Comparable sales">
                <Comparables listingId={listing.id} pricePerSqftCents={listing.price_per_sqft_cents} />
              </Section>
            ) : null}
          </div>

          <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start" aria-label="Pricing and contact">
            <ListingActions listing={listing} />
            <div className="rounded-xl border bg-card p-6">
              <p className="eyebrow mb-4">Presented by</p>
              <div className="flex items-center gap-4">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-full bg-muted">
                  {listing.agent.photo_url ? <Image src={listing.agent.photo_url} alt={`Portrait of ${listing.agent.name}`} fill sizes="64px" className="object-cover" /> : null}
                </div>
                <div className="min-w-0">
                  <Link href={`/agents/${listing.agent.slug}`} className="font-serif text-xl underline-offset-4 hover:underline">
                    {listing.agent.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{listing.organization.name}</p>
                </div>
              </div>
              <div className="mt-4 space-y-1.5 text-sm">
                {listing.agent.phone ? (
                  <a href={`tel:${listing.agent.phone.replace(/[^+\d]/g, "")}`} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
                    <PhoneIcon className="size-3.5" /> {listing.agent.phone}
                  </a>
                ) : null}
                {listing.agent.email ? (
                  <a href={`mailto:${listing.agent.email}`} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
                    <MailIcon className="size-3.5" /> {listing.agent.email}
                  </a>
                ) : null}
              </div>
              <div className="mt-5 border-t pt-5">
                <InquiryForm listingId={listing.id} listingTitle={listing.title} agentFirstName={agentFirst} />
              </div>
            </div>
          </aside>
        </div>
      </div>
    </article>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ListingDetail } from "@/components/listing/listing-detail";
import { PrivateGate } from "@/components/listing/private-gate";
import { orNull, publicApi } from "@/lib/api/server";
import type { Listing } from "@/lib/api/types";
import { SITE_URL } from "@/lib/env";
import { formatPriceShort } from "@/lib/format";
import { PROPERTY_TYPE_LABEL } from "@/lib/labels";

export const revalidate = 60;

/** Rendered on first request, then cached and revalidated (ISR) — no build-time dependency on the API. */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

const getListing = cache((slug: string) => orNull(publicApi(60).listings.get(slug)));
const isTeaser = (l: Listing) => l.teaser || (l.visibility === "PRIVATE_EXCLUSIVE" && l.price_cents === null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const l = await getListing(slug);
  if (!l) return { title: "Residence not found" };
  const teaser = isTeaser(l);
  const name = l.title.replace(/^Private Exclusive · /, "");
  const title = teaser ? `${name} — Private exclusive` : `${name} · ${formatPriceShort(l.price_cents)}`;
  const description = teaser
    ? `${l.headline}. An off-market residence in ${l.address.neighborhood}, available to verified buyers by private access.`
    : `${l.headline}. ${l.beds} bedrooms, ${l.baths} baths, ${l.interior_sqft ? `${l.interior_sqft.toLocaleString("en-US")} sq ft ` : ""}${PROPERTY_TYPE_LABEL[l.property_type].toLowerCase()} in ${l.address.neighborhood}, ${l.address.city}.`;
  const cover = l.media[0]?.url;
  return {
    title,
    description,
    alternates: { canonical: `/listings/${l.slug}` },
    robots: teaser ? { index: false, follow: true } : undefined,
    openGraph: { title, description, type: "website", url: `/listings/${l.slug}`, images: cover && !teaser ? [{ url: cover, width: 1600, height: 1067, alt: name }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: cover && !teaser ? [cover] : undefined },
  };
}

function jsonLd(l: Listing) {
  const url = `${SITE_URL}/listings/${l.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: l.title,
    description: l.headline,
    url,
    datePosted: l.listed_at ?? l.created_at,
    image: l.media.filter((m) => m.kind === "PHOTO").map((m) => m.url),
    offers: {
      "@type": "Offer",
      price: (l.price_cents ?? 0) / 100,
      priceCurrency: l.currency,
      availability: l.status === "SOLD" ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      businessFunction: l.kind === "LEASE" ? "http://purl.org/goodrelations/v1#LeaseOut" : "http://purl.org/goodrelations/v1#Sell",
      seller: { "@type": "RealEstateAgent", name: l.agent.name, telephone: l.agent.phone ?? undefined, worksFor: { "@type": "Organization", name: l.organization.name } },
    },
    about: {
      "@type": l.property_type === "CONDO" || l.property_type === "PENTHOUSE" ? "Apartment" : "SingleFamilyResidence",
      numberOfRooms: l.beds,
      numberOfBedrooms: l.beds,
      numberOfBathroomsTotal: l.baths + l.half_baths,
      floorSize: { "@type": "QuantitativeValue", value: l.interior_sqft, unitCode: "FTK" },
      yearBuilt: l.year_built ?? undefined,
      address: {
        "@type": "PostalAddress",
        streetAddress: l.address.line1,
        addressLocality: l.address.city,
        addressRegion: l.address.state,
        postalCode: l.address.zip,
        addressCountry: l.address.country,
      },
      geo: l.location ? { "@type": "GeoCoordinates", latitude: l.location.lat, longitude: l.location.lng } : undefined,
    },
  };
}

export default async function ListingPage({ params }: Props) {
  const { slug } = await params;
  const listing = await getListing(slug);
  if (!listing) notFound();
  if (isTeaser(listing)) return <PrivateGate initial={listing} />;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(listing)).replace(/</g, "\\u003c") }} />
      <ListingDetail listing={listing} />
    </>
  );
}

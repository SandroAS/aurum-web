import Image from "next/image";
import Link from "next/link";
import { LockIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Listing } from "@/lib/api/types";
import { baths, beds, formatPriceShort, formatSqft } from "@/lib/format";
import { LISTING_STATUS, PROPERTY_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { FavoriteButton } from "./favorite-button";

export function ListingCard({ listing, className, priority, sizes = "(min-width: 1280px) 30vw, (min-width: 768px) 45vw, 100vw", onHover }: {
  listing: Listing;
  className?: string;
  priority?: boolean;
  sizes?: string;
  onHover?: (id: string | null) => void;
}) {
  const cover = listing.media[0]?.url;
  const teaser = listing.teaser || (listing.visibility === "PRIVATE_EXCLUSIVE" && listing.price_cents === null);
  const status = LISTING_STATUS[listing.status];
  return (
    <article
      data-testid="listing-card"
      data-visibility={listing.visibility}
      data-teaser={teaser ? "true" : "false"}
      className={cn("group relative", className)}
      onMouseEnter={onHover ? () => onHover(listing.id) : undefined}
      onMouseLeave={onHover ? () => onHover(null) : undefined}
    >
      <Link href={`/listings/${listing.slug}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted">
          {cover ? (
            <Image
              src={cover}
              alt={`${listing.title} in ${listing.address.neighborhood}`}
              fill
              sizes={sizes}
              priority={priority}
              className={cn("object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]", teaser && "scale-110 blur-xl")}
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {listing.visibility === "PRIVATE_EXCLUSIVE" ? (
              <Badge variant="glass">
                <LockIcon /> Private exclusive
              </Badge>
            ) : null}
            {listing.status !== "ACTIVE" ? <Badge variant="glass">{status.label}</Badge> : null}
            {listing.kind === "LEASE" ? <Badge variant="glass">For lease</Badge> : null}
          </div>
          <p className="absolute bottom-3 left-4 font-serif text-2xl text-white drop-shadow-sm">
            {teaser ? "Price upon request" : formatPriceShort(listing.price_cents)}
            {listing.kind === "LEASE" && !teaser ? <span className="ml-1 font-sans text-sm opacity-80">/mo</span> : null}
          </p>
        </div>
        <div className="mt-3 space-y-1 px-0.5">
          <p className="text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">
            {listing.address.neighborhood} · {listing.address.city === listing.address.neighborhood ? listing.address.state : listing.address.city}
          </p>
          <h3 className="font-serif text-xl leading-snug group-hover:underline group-hover:decoration-gold/60 group-hover:underline-offset-4">{listing.title}</h3>
          <p className="tabular text-sm text-muted-foreground">
            {beds(listing.beds)} · {baths(listing.baths, listing.half_baths)} · {formatSqft(listing.interior_sqft)} · {PROPERTY_TYPE_LABEL[listing.property_type]}
          </p>
        </div>
      </Link>
      <FavoriteButton listingId={listing.id} title={listing.title} className="absolute right-3 top-3" />
    </article>
  );
}

export function ListingCardSkeleton() {
  return (
    <div aria-hidden>
      <div className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />
      <div className="mt-3 space-y-2">
        <div className="h-3 w-28 animate-pulse rounded bg-muted" />
        <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

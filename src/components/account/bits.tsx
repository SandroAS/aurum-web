import Image from "next/image";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import type { ListingSummary } from "@/lib/api/types";
import { formatPriceShort } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Compact listing row: thumbnail + title + neighborhood. */
export function ListingThumb({ listing, className, size = "md", href = true }: { listing: ListingSummary; className?: string; size?: "sm" | "md" | "lg"; href?: boolean }) {
  const dims = size === "sm" ? "size-12" : size === "lg" ? "h-20 w-28" : "h-14 w-20";
  const body = (
    <>
      <span className={cn("relative shrink-0 overflow-hidden rounded-md bg-muted", dims)}>
        {listing.cover_url ? <Image src={listing.cover_url} alt="" fill sizes="120px" className="object-cover" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-serif text-lg leading-tight">{listing.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {listing.address.neighborhood}
          {listing.address.city !== listing.address.neighborhood ? ` · ${listing.address.city}` : ""}
          {listing.price_cents ? ` · ${formatPriceShort(listing.price_cents)}` : ""}
        </span>
      </span>
    </>
  );
  return href ? (
    <Link href={`/listings/${listing.slug}`} className={cn("flex min-w-0 items-center gap-3 hover:[&_span.font-serif]:underline", className)}>
      {body}
    </Link>
  ) : (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>{body}</div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

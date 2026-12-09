"use client";

import { CalendarIcon, HandCoinsIcon, Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Listing } from "@/lib/api/types";
import { formatMoney, formatPriceShort } from "@/lib/format";
import { calculateMortgage } from "@/lib/mortgage";
import { FavoriteButton } from "./favorite-button";
import { OfferDialog } from "./offer-dialog";
import { ShowingDialog } from "./showing-dialog";

const canOffer = (l: Listing) => l.kind === "SALE" && (l.status === "ACTIVE" || l.status === "COMING_SOON");

function share(title: string) {
  const url = window.location.href;
  if (navigator.share) void navigator.share({ title, url }).catch(() => undefined);
  else void navigator.clipboard?.writeText(url).then(() => toast.success("Link copied"));
}

/** Price + primary actions. Sticky card on desktop, fixed bottom bar on mobile. */
export function ListingActions({ listing }: { listing: Listing }) {
  const monthly =
    listing.price_cents && listing.kind === "SALE"
      ? calculateMortgage({ price: listing.price_cents / 100, downPaymentPct: 30, ratePct: 6.25, termYears: 30, taxYearly: (listing.tax_cents_yearly ?? 0) / 100, hoaMonthly: (listing.hoa_cents_monthly ?? 0) / 100 }).totalMonthly
      : null;
  const showing = (cls?: string) => (
    <ShowingDialog
      listingId={listing.id}
      title={listing.title}
      trigger={(open) => (
        <Button data-testid="request-showing" size="lg" className={cls} onClick={open} disabled={listing.status === "SOLD"}>
          <CalendarIcon /> Request a showing
        </Button>
      )}
    />
  );
  const offer = (cls?: string) =>
    canOffer(listing) ? (
      <OfferDialog
        listing={listing}
        trigger={(open) => (
          <Button variant="gold" size="lg" className={cls} onClick={open}>
            <HandCoinsIcon /> Make an offer
          </Button>
        )}
      />
    ) : null;

  return (
    <>
      <div className="rounded-xl border bg-card p-6 shadow-[0_20px_50px_-30px_rgba(20,16,8,0.35)]">
        <p className="text-[0.7rem] uppercase tracking-[0.22em] text-muted-foreground">{listing.status === "SOLD" ? "Sold for" : listing.kind === "LEASE" ? "Monthly lease" : "Offered at"}</p>
        <p className="tabular mt-1 font-serif text-4xl">{formatMoney(listing.status === "SOLD" ? listing.sold_price_cents ?? listing.price_cents : listing.price_cents)}</p>
        {monthly ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Est. {formatMoney(Math.round(monthly * 100))}/mo · <a href="#mortgage" className="underline underline-offset-4">calculate</a>
          </p>
        ) : null}
        {listing.price_per_sqft_cents ? <p className="text-sm text-muted-foreground">{formatPriceShort(listing.price_per_sqft_cents)} / sq ft</p> : null}
        <div className="mt-6 flex flex-col gap-2">
          {showing("w-full")}
          {offer("w-full")}
        </div>
        <div className="mt-4 flex items-center justify-center gap-3 border-t pt-4">
          <FavoriteButton listingId={listing.id} title={listing.title} variant="inline" />
          <Button variant="outline" size="icon" className="rounded-full" onClick={() => share(listing.title)} aria-label="Share this residence">
            <Share2Icon />
          </Button>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="min-w-0 flex-1">
          <p className="tabular truncate font-serif text-xl leading-tight">{formatPriceShort(listing.price_cents)}</p>
          <p className="truncate text-xs text-muted-foreground">{listing.address.neighborhood}</p>
        </div>
        <ShowingDialog
          listingId={listing.id}
          title={listing.title}
          trigger={(open) => (
            <Button size="sm" onClick={open}>
              Tour
            </Button>
          )}
        />
        {canOffer(listing) ? (
          <OfferDialog
            listing={listing}
            trigger={(open) => (
              <Button size="sm" variant="gold" onClick={open}>
                Offer
              </Button>
            )}
          />
        ) : null}
      </div>
    </>
  );
}

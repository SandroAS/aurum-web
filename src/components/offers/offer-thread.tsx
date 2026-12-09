import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react";
import type { Offer, OfferTerms } from "@/lib/api/types";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { CONTINGENCY_LABEL } from "@/lib/schemas/offer";
import { cn } from "@/lib/utils";

export function TermsSummary({ terms, compareTo, className }: { terms: OfferTerms; compareTo?: OfferTerms; className?: string }) {
  const delta = compareTo ? terms.amount_cents - compareTo.amount_cents : 0;
  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3", className)}>
      <div>
        <dt className="text-xs text-muted-foreground">Price</dt>
        <dd className="tabular flex items-center gap-1 font-medium">
          {formatMoney(terms.amount_cents)}
          {delta ? (
            <span className={cn("inline-flex items-center text-xs", delta > 0 ? "text-success" : "text-destructive")}>
              {delta > 0 ? <ArrowUpRightIcon className="size-3" /> : <ArrowDownRightIcon className="size-3" />}
              {formatMoney(Math.abs(delta))}
            </span>
          ) : null}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Earnest money</dt>
        <dd className="tabular font-medium">{formatMoney(terms.earnest_money_cents)}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Financing</dt>
        <dd className="font-medium">{terms.financing === "CASH" ? "All cash" : `Mortgage · ${terms.down_payment_pct}% down`}</dd>
      </div>
      <div className="col-span-2">
        <dt className="text-xs text-muted-foreground">Contingencies</dt>
        <dd className="font-medium">{terms.contingencies.length ? terms.contingencies.map((c) => CONTINGENCY_LABEL[c]).join(", ") : "None"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Closing</dt>
        <dd className="font-medium">{formatDate(terms.closing_date)}</dd>
      </div>
    </dl>
  );
}

/** Negotiation history rendered as a conversation; `perspective` decides which side is "you". */
export function OfferThread({ offer, perspective }: { offer: Offer; perspective: "BUYER" | "AGENT" }) {
  return (
    <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-border" aria-label="Negotiation history">
      {offer.history.map((h, i) => {
        const mine = h.by === perspective;
        const who = h.by === "BUYER" ? offer.buyer.name : `${offer.agent.name} (listing agent)`;
        return (
          <li key={h.version} className="relative pl-10">
            <span
              className={cn(
                "absolute left-0 top-1 flex size-8 items-center justify-center rounded-full border-2 border-background text-[0.65rem] font-semibold",
                mine ? "bg-primary text-primary-foreground" : "bg-gold text-ink",
              )}
              aria-hidden
            >
              v{h.version}
            </span>
            <div className={cn("rounded-xl border p-4", mine ? "bg-card" : "bg-gold-soft/30")}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {mine ? "You" : who}
                  <span className="font-normal text-muted-foreground"> · {i === 0 ? "initial offer" : "counter-offer"}</span>
                </p>
                <time className="text-xs text-muted-foreground" dateTime={h.created_at}>
                  {formatDateTime(h.created_at)}
                </time>
              </div>
              <TermsSummary terms={h.terms} compareTo={offer.history[i - 1]?.terms} />
              {h.message ? <blockquote className="mt-3 border-l-2 border-gold pl-3 text-sm italic text-muted-foreground">“{h.message}”</blockquote> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

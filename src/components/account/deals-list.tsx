"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, FileSignatureIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api/browser";
import { formatDate, formatMoney } from "@/lib/format";
import { DEAL_STATUS, EARNEST_STATUS, MILESTONE_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { ListSkeleton } from "./bits";

export function DealsList() {
  const q = useQuery({ queryKey: qk.myDeals, queryFn: () => api.me.deals() });
  const deals = q.data?.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Buying" title="Deals & escrow" description="From accepted offer to keys in hand — milestones, documents and funds in one place." />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <ListSkeleton /> : null}
      {q.data && deals.length === 0 ? (
        <EmptyState icon={FileSignatureIcon} title="No deals yet" description="Once an offer is accepted, your escrow tracker appears here." />
      ) : null}
      <ul className="space-y-4">
        {deals.map((d) => {
          const done = d.milestones.filter((m) => m.status !== "PENDING").length;
          const next = d.milestones.find((m) => m.status === "PENDING");
          const closing = d.milestones.find((m) => m.key === "CLOSING");
          return (
            <li key={d.id}>
              <Link href={`/account/deals/${d.id}`} data-testid="deal-link" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Card className="flex flex-col overflow-hidden transition-shadow group-hover:shadow-lg sm:flex-row">
                  <div className="relative aspect-[16/9] sm:aspect-auto sm:w-64">
                    {d.listing.cover_url ? <Image src={d.listing.cover_url} alt="" fill sizes="256px" className="object-cover" /> : null}
                  </div>
                  <div className="flex flex-1 flex-col gap-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{d.listing.address.neighborhood}</p>
                        <h2 className="font-serif text-2xl group-hover:underline">{d.listing.title}</h2>
                        <p className="tabular text-sm text-muted-foreground">{formatMoney(d.price_cents)}</p>
                      </div>
                      <div className="flex gap-2">
                        <StatusBadge map={DEAL_STATUS} value={d.status} />
                        <StatusBadge map={EARNEST_STATUS} value={d.earnest_money.status} />
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 flex justify-between text-xs text-muted-foreground">
                        <span>
                          {done} of {d.milestones.length} milestones
                          {next ? ` · next: ${MILESTONE_LABEL[next.key]}` : ""}
                        </span>
                        <span>Closing {formatDate(closing?.due_at)}</span>
                      </div>
                      <Progress value={(done / d.milestones.length) * 100} aria-label="Escrow progress" />
                    </div>
                    <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium">
                      Open tracker <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

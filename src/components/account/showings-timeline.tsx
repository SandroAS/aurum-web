"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarClockIcon, MapPinIcon, StarIcon, VideoIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/avatar";
import { api } from "@/lib/api/browser";
import type { ShowingRequest } from "@/lib/api/types";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { SHOWING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ListingThumb, ListSkeleton } from "./bits";

const when = (s: ShowingRequest) => (s.confirmed_slot ?? s.requested_slots[0])?.starts_at ?? s.created_at;
const ACTIVE = ["REQUESTED", "CONFIRMED", "RESCHEDULED"];

function ShowingItem({ s }: { s: ShowingRequest }) {
  const d = new Date(when(s));
  return (
    <li className="relative pl-20 sm:pl-24">
      <div className="absolute left-0 top-0 flex w-16 flex-col items-center rounded-lg border bg-card py-2 text-center sm:w-20">
        <span className="text-[0.65rem] uppercase tracking-[0.2em] text-muted-foreground">{formatDate(d, "MMM")}</span>
        <span className="font-serif text-3xl leading-none">{formatDate(d, "d")}</span>
        <span className="text-[0.65rem] text-muted-foreground">{formatDate(d, "EEE")}</span>
      </div>
      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <ListingThumb listing={s.listing} size="lg" />
          <StatusBadge map={SHOWING_STATUS} value={s.status} />
        </div>
        <div className="mt-4 grid gap-4 text-sm sm:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            {s.confirmed_slot ? (
              <p className="flex items-center gap-2 font-medium">
                <CalendarClockIcon className="size-4 text-gold-strong" aria-hidden />
                {formatDateTime(s.confirmed_slot.starts_at)} – {formatTime(s.confirmed_slot.ends_at)}
              </p>
            ) : (
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{s.status === "RESCHEDULED" ? "Times proposed by your agent" : "Your requested times"}</p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {s.requested_slots.map((slot) => (
                    <li key={slot.starts_at} className="rounded-full border px-2.5 py-1 text-xs">
                      {formatDateTime(slot.starts_at)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="flex items-center gap-2 text-muted-foreground">
              {s.kind === "VIDEO" ? <VideoIcon className="size-4" aria-hidden /> : <MapPinIcon className="size-4" aria-hidden />}
              {s.kind === "VIDEO" ? "Private video tour" : "In-person showing"}
            </p>
            {s.notes ? <p className="text-muted-foreground">“{s.notes}”</p> : null}
            {s.feedback ? (
              <div className="rounded-lg bg-muted/50 p-3">
                <p className="flex items-center gap-0.5" aria-label={`Rated ${s.feedback.rating} of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <StarIcon key={i} className={cn("size-3.5", i < s.feedback!.rating ? "fill-gold text-gold" : "text-border")} aria-hidden />
                  ))}
                </p>
                <p className="mt-1 text-sm">{s.feedback.comment}</p>
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-2 self-end">
            <UserAvatar name={s.agent.name} src={s.agent.avatar_url} className="size-8" />
            <div className="text-xs">
              <p className="font-medium">{s.agent.name}</p>
              <p className="text-muted-foreground">Listing advisor</p>
            </div>
          </div>
        </div>
      </Card>
    </li>
  );
}

export function ShowingsTimeline() {
  const q = useQuery({ queryKey: qk.myShowings, queryFn: () => api.me.showings() });
  const all = [...(q.data?.data ?? [])];
  const upcoming = all.filter((s) => ACTIVE.includes(s.status)).sort((a, b) => when(a).localeCompare(when(b)));
  const past = all.filter((s) => !ACTIVE.includes(s.status)).sort((a, b) => when(b).localeCompare(when(a)));
  return (
    <div>
      <PageHeader
        eyebrow="Tours"
        title="Showings"
        description="Private and video tours you've requested. Your advisor confirms a time or proposes alternatives."
        actions={
          <Button asChild variant="outline">
            <Link href="/search">Find a home to tour</Link>
          </Button>
        }
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <ListSkeleton /> : null}
      {q.data && all.length === 0 ? (
        <EmptyState icon={CalendarClockIcon} title="No showings yet" description="Request a showing from any listing — pick up to three times that suit you." />
      ) : null}
      {upcoming.length ? (
        <section aria-labelledby="up" className="mb-12">
          <h2 id="up" className="mb-5 font-serif text-2xl">
            Upcoming
          </h2>
          <ol className="space-y-5">
            {upcoming.map((s) => (
              <ShowingItem key={s.id} s={s} />
            ))}
          </ol>
        </section>
      ) : null}
      {past.length ? (
        <section aria-labelledby="past">
          <h2 id="past" className="mb-5 font-serif text-2xl text-muted-foreground">
            Past
          </h2>
          <ol className="space-y-5 opacity-90">
            {past.map((s) => (
              <ShowingItem key={s.id} s={s} />
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

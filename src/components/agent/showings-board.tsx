"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, addWeeks, format, isSameDay, startOfWeek } from "date-fns";
import { toast } from "sonner";
import { CalendarClockIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, Loader2Icon, StarIcon, VideoIcon, XIcon, RepeatIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Paginated, ShowingRequest, ShowingStatus, Slot } from "@/lib/api/types";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { SHOWING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 14 }, (_, i) => i + 8); // 8:00–21:00 local
const ROW = 44; // px per hour

const slotOf = (s: ShowingRequest): Slot | undefined => s.confirmed_slot ?? s.requested_slots[0];

type Action =
  | { kind: "confirm"; slot: Slot }
  | { kind: "reschedule"; slots: Slot[] }
  | { kind: "decline"; reason?: string }
  | { kind: "complete"; feedback?: { rating: number; comment: string } };

const NEXT_STATUS: Record<Action["kind"], ShowingStatus> = { confirm: "CONFIRMED", reschedule: "RESCHEDULED", decline: "DECLINED", complete: "COMPLETED" };
const VERB: Record<Action["kind"], string> = { confirm: "Showing confirmed", reschedule: "New times proposed", decline: "Showing declined", complete: "Showing completed" };

function useShowingAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: Action }) => {
      switch (action.kind) {
        case "confirm":
          return api.agent.confirmShowing(id, action.slot);
        case "reschedule":
          return api.agent.rescheduleShowing(id, action.slots);
        case "decline":
          return api.agent.declineShowing(id, action.reason);
        case "complete":
          return api.agent.completeShowing(id, action.feedback);
      }
    },
    onMutate: async ({ id, action }) => {
      await qc.cancelQueries({ queryKey: qk.agentShowings });
      const prev = qc.getQueryData<Paginated<ShowingRequest>>(qk.agentShowings);
      if (prev) {
        const next: Paginated<ShowingRequest> = {
          ...prev,
          data: prev.data.map((s): ShowingRequest =>
            s.id !== id
              ? s
              : {
                  ...s,
                  status: NEXT_STATUS[action.kind],
                  confirmed_slot: action.kind === "confirm" ? action.slot : action.kind === "reschedule" ? null : s.confirmed_slot,
                  requested_slots: action.kind === "reschedule" ? action.slots : s.requested_slots,
                },
          ),
        };
        qc.setQueryData(qk.agentShowings, next);
      }
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.agentShowings, ctx.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: (_s, { action }) => toast.success(VERB[action.kind]),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.agentShowings });
      void qc.invalidateQueries({ queryKey: qk.agentDashboard });
    },
  });
}

function WeekGrid({ showings, week, onSelect }: { showings: ShowingRequest[]; week: Date; onSelect: (s: ShowingRequest) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const today = new Date();
  const placed = showings.filter((s) => ["CONFIRMED", "REQUESTED", "RESCHEDULED", "COMPLETED"].includes(s.status));
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[760px] grid-cols-[56px_repeat(7,1fr)]">
        <div />
        {days.map((d) => (
          <div key={d.toISOString()} className={cn("border-b px-2 pb-2 text-center", isSameDay(d, today) && "text-gold-strong")}>
            <p className="text-[0.65rem] uppercase tracking-[0.2em] text-muted-foreground">{format(d, "EEE")}</p>
            <p className={cn("mx-auto mt-1 flex size-8 items-center justify-center rounded-full font-serif text-lg", isSameDay(d, today) && "bg-gold text-ink")}>{format(d, "d")}</p>
          </div>
        ))}
        <div className="relative" style={{ height: HOURS.length * ROW }}>
          {HOURS.map((h, i) => (
            <span key={h} className="absolute right-2 -translate-y-1/2 text-[0.65rem] text-muted-foreground" style={{ top: i * ROW }}>
              {format(new Date(2026, 0, 1, h), "h a")}
            </span>
          ))}
        </div>
        {days.map((d) => {
          const items = placed.filter((s) => {
            const sl = slotOf(s);
            return sl && isSameDay(new Date(sl.starts_at), d);
          });
          return (
            <div key={d.toISOString()} className={cn("relative border-l", isSameDay(d, today) && "bg-gold-soft/20")} style={{ height: HOURS.length * ROW }}>
              {HOURS.map((h, i) => (
                <div key={h} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: i * ROW }} />
              ))}
              {items.map((s) => {
                const sl = slotOf(s)!;
                const start = new Date(sl.starts_at);
                const end = new Date(sl.ends_at);
                const top = Math.max(0, (start.getHours() + start.getMinutes() / 60 - HOURS[0]!) * ROW);
                const height = Math.max(28, ((end.getTime() - start.getTime()) / 3_600_000) * ROW - 4);
                const confirmed = s.status === "CONFIRMED" || s.status === "COMPLETED";
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelect(s)}
                    className={cn(
                      "absolute inset-x-1 overflow-hidden rounded-md border px-2 py-1 text-left text-[0.7rem] leading-tight shadow-sm transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-ring",
                      confirmed ? "border-gold/50 bg-primary text-primary-foreground" : "border-dashed border-gold bg-gold-soft/70 text-foreground",
                      s.status === "COMPLETED" && "opacity-60",
                    )}
                    style={{ top: top + 2, height }}
                  >
                    <span className="block truncate font-medium">{s.listing.title}</span>
                    <span className="block truncate opacity-80">
                      {formatTime(sl.starts_at)} · {s.client.name}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SlotEditor({ slots, onChange }: { slots: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="space-y-2">
      {slots.map((v, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input aria-label={`Proposed time ${i + 1}`} type="datetime-local" value={v} onChange={(e) => onChange(slots.map((x, j) => (j === i ? e.target.value : x)))} />
          {slots.length > 1 ? (
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove time" onClick={() => onChange(slots.filter((_, j) => j !== i))}>
              <Trash2Icon />
            </Button>
          ) : null}
        </div>
      ))}
      {slots.length < 3 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...slots, ""])}>
          <PlusIcon /> Add time
        </Button>
      ) : null}
    </div>
  );
}

function RequestCard({ s }: { s: ShowingRequest }) {
  const action = useShowingAction();
  const [slotIdx, setSlotIdx] = useState("0");
  const [dialog, setDialog] = useState<"reschedule" | "decline" | null>(null);
  const [reason, setReason] = useState("");
  const [proposed, setProposed] = useState<string[]>([""]);
  const pending = action.isPending;

  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <UserAvatar name={s.client.name} src={s.client.avatar_url} className="size-9" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">{s.client.name}</p>
            <StatusBadge map={SHOWING_STATUS} value={s.status} />
            {s.kind === "VIDEO" ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <VideoIcon className="size-3" /> Video
              </span>
            ) : null}
          </div>
          <p className="truncate text-sm text-muted-foreground">{s.listing.title}</p>
          {s.notes ? <p className="mt-2 text-sm italic text-muted-foreground">“{s.notes}”</p> : null}
        </div>
      </div>
      <RadioGroup value={slotIdx} onValueChange={setSlotIdx} className="mt-4 gap-2" aria-label="Requested times">
        {s.requested_slots.map((sl, i) => (
          <Label key={i} htmlFor={`${s.id}-slot-${i}`} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 font-normal", slotIdx === String(i) && "border-gold bg-gold-soft/40")}>
            <RadioGroupItem id={`${s.id}-slot-${i}`} value={String(i)} />
            <span className="tabular text-sm">
              {formatDateTime(sl.starts_at)} – {formatTime(sl.ends_at)}
            </span>
          </Label>
        ))}
      </RadioGroup>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => action.mutate({ id: s.id, action: { kind: "confirm", slot: s.requested_slots[Number(slotIdx)]! } })}>
          {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Confirm
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setDialog("reschedule")}>
          <RepeatIcon /> Propose times
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setDialog("decline")}>
          <XIcon /> Decline
        </Button>
      </div>

      <Dialog open={dialog === "reschedule"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Propose new times</DialogTitle>
            <DialogDescription>Offer up to three one-hour windows for {s.client.name} to choose from.</DialogDescription>
          </DialogHeader>
          <SlotEditor slots={proposed} onChange={setProposed} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const slots = proposed.filter(Boolean).map((v) => {
                  const start = new Date(v);
                  return { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3_600_000).toISOString() };
                });
                if (!slots.length) {
                  toast.error("Add at least one time");
                  return;
                }
                if (slots.some((x) => new Date(x.starts_at).getTime() < Date.now())) {
                  toast.error("Proposed times must be in the future");
                  return;
                }
                action.mutate({ id: s.id, action: { kind: "reschedule", slots } });
                setDialog(null);
              }}
            >
              Send proposal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "decline"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline showing</DialogTitle>
            <DialogDescription>The client will be notified. A short reason helps keep the relationship warm.</DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sellers are traveling that week…" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                action.mutate({ id: s.id, action: { kind: "decline", reason: reason.trim() || undefined } });
                setDialog(null);
              }}
            >
              Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function CompleteDialog({ showing, onClose }: { showing: ShowingRequest | null; onClose: () => void }) {
  const action = useShowingAction();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  if (!showing) return null;
  const sl = slotOf(showing);
  const canComplete = showing.status === "CONFIRMED";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{showing.listing.title}</DialogTitle>
          <DialogDescription>
            {showing.client.name} · {sl ? `${formatDateTime(sl.starts_at)} – ${formatTime(sl.ends_at)}` : ""} · {showing.kind === "VIDEO" ? "Video tour" : "In person"}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <StatusBadge map={SHOWING_STATUS} value={showing.status} />
        </div>
        {showing.feedback ? (
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="flex gap-0.5 text-gold">{"★".repeat(showing.feedback.rating)}</p>
            <p className="mt-1 italic">“{showing.feedback.comment}”</p>
          </div>
        ) : null}
        {canComplete ? (
          <div className="space-y-3">
            <p className="text-sm font-medium">Mark as completed</p>
            <div className="flex gap-1" role="radiogroup" aria-label="Client interest rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => setRating(n)} className="rounded p-0.5 focus-visible:outline-2 focus-visible:outline-ring">
                  <StarIcon className={cn("size-6", n <= rating ? "fill-gold text-gold" : "text-muted-foreground")} />
                </button>
              ))}
            </div>
            <Textarea aria-label="Feedback" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How did the client respond?" />
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {canComplete ? (
            <Button
              onClick={() => {
                action.mutate({ id: showing.id, action: { kind: "complete", feedback: { rating, comment: comment.trim() } } });
                onClose();
              }}
            >
              <CheckIcon /> Complete showing
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ShowingsBoard() {
  const q = useQuery({ queryKey: qk.agentShowings, queryFn: () => api.agent.showings() });
  const [week, setWeek] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [selected, setSelected] = useState<ShowingRequest | null>(null);
  const all = useMemo(() => q.data?.data ?? [], [q.data]);
  const requests = all.filter((s) => s.status === "REQUESTED" || s.status === "RESCHEDULED");
  const agenda = useMemo(() => {
    const upcoming = all
      .filter((s) => s.status === "CONFIRMED" && s.confirmed_slot && new Date(s.confirmed_slot.ends_at).getTime() > Date.now() - 86400_000)
      .sort((a, b) => a.confirmed_slot!.starts_at.localeCompare(b.confirmed_slot!.starts_at));
    const groups = new Map<string, ShowingRequest[]>();
    for (const s of upcoming) {
      const key = formatDate(s.confirmed_slot!.starts_at, "yyyy-MM-dd");
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    return [...groups.entries()];
  }, [all]);

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  return (
    <div data-testid="agent-showings" className="space-y-6">
      <PageHeader
        eyebrow="Calendar"
        title="Showings"
        description={`${requests.length} request${requests.length === 1 ? "" : "s"} awaiting your response · ${all.filter((s) => s.status === "CONFIRMED").length} confirmed`}
      />
      <div className="grid gap-6 2xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>
                {format(week, "MMM d")} – {format(addDays(week, 6), "MMM d, yyyy")}
              </CardTitle>
              <CardDescription>Solid = confirmed · dashed = awaiting confirmation</CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" aria-label="Previous week" onClick={() => setWeek((w) => addWeeks(w, -1))}>
                <ChevronLeftIcon />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setWeek(startOfWeek(new Date(), { weekStartsOn: 1 }))}>
                Today
              </Button>
              <Button variant="outline" size="icon-sm" aria-label="Next week" onClick={() => setWeek((w) => addWeeks(w, 1))}>
                <ChevronRightIcon />
              </Button>
            </div>
          </CardHeader>
          <CardContent>{q.isPending ? <Skeleton className="h-[620px]" /> : <WeekGrid showings={all} week={week} onSelect={setSelected} />}</CardContent>
        </Card>

        <div className="grid content-start gap-6 xl:grid-cols-2 2xl:grid-cols-1">
          <section aria-labelledby="req-h">
            <h2 id="req-h" className="mb-3 font-serif text-xl">
              Requests
            </h2>
            {q.isPending ? (
              <Skeleton className="h-48 rounded-xl" />
            ) : requests.length ? (
              <ul className="space-y-3">
                {requests.map((s) => (
                  <RequestCard key={s.id} s={s} />
                ))}
              </ul>
            ) : (
              <EmptyState icon={CalendarClockIcon} title="Inbox zero" description="New showing requests will appear here." />
            )}
          </section>
          <section aria-labelledby="agenda-h">
            <h2 id="agenda-h" className="mb-3 font-serif text-xl">
              Agenda
            </h2>
            {agenda.length === 0 ? <p className="text-sm text-muted-foreground">No confirmed showings ahead.</p> : null}
            <div className="space-y-4">
              {agenda.map(([day, items]) => (
                <div key={day}>
                  <p className="eyebrow mb-2">{formatDate(day, "EEEE, MMM d")}</p>
                  <ul className="space-y-2">
                    {items.map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => setSelected(s)} className="flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left hover:border-gold/50">
                          <span className="tabular w-16 shrink-0 text-sm font-medium">{formatTime(s.confirmed_slot!.starts_at)}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{s.listing.title}</span>
                            <span className="block truncate text-xs text-muted-foreground">{s.client.name}</span>
                          </span>
                          {s.kind === "VIDEO" ? <VideoIcon className="size-4 text-muted-foreground" aria-label="Video" /> : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      <CompleteDialog showing={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

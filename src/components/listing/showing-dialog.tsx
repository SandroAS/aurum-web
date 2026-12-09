"use client";

import { useMemo, useState } from "react";
import { addDays, format, setHours, setMinutes, startOfDay } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarCheckIcon, Loader2Icon, VideoIcon, XIcon, FootprintsIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { ShowingKind, Slot } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { useRequireClient } from "./use-require-client";

const TIMES: [number, number][] = [
  [10, 0],
  [11, 30],
  [13, 0],
  [14, 30],
  [16, 0],
  [17, 30],
];

export function ShowingDialog({ listingId, title, trigger }: { listingId: string; title: string; trigger: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { ensure } = useRequireClient();
  const qc = useQueryClient();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(startOfDay(new Date()), i + 1)), []);
  const [day, setDay] = useState(0);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [kind, setKind] = useState<ShowingKind>("IN_PERSON");
  const [notes, setNotes] = useState("");

  const m = useMutation({
    mutationFn: () => api.listings.requestShowing(listingId, { requested_slots: slots, kind, notes: notes.trim() || undefined }),
    onSuccess: () => {
      toast.success("Showing requested", { description: `Your advisor will confirm one of your ${slots.length} proposed time${slots.length > 1 ? "s" : ""}.` });
      setOpen(false);
      setSlots([]);
      setNotes("");
      void qc.invalidateQueries({ queryKey: qk.myShowings });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggle = (slot: Slot) =>
    setSlots((cur) => (cur.some((s) => s.starts_at === slot.starts_at) ? cur.filter((s) => s.starts_at !== slot.starts_at) : cur.length >= 3 ? cur : [...cur, slot]));

  return (
    <>
      {trigger(() => ensure("request a showing") && setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Request a showing</DialogTitle>
            <DialogDescription>{title} — propose up to three times. Private tours are typically 60 minutes.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (slots.length) m.mutate();
            }}
          >
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Tour type</legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup">
                {(
                  [
                    ["IN_PERSON", "In person", FootprintsIcon],
                    ["VIDEO", "Live video", VideoIcon],
                  ] as const
                ).map(([k, label, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    onClick={() => setKind(k)}
                    className={cn("flex items-center gap-2 rounded-lg border p-3 text-sm transition-colors", kind === k ? "border-gold bg-gold-soft/40" : "hover:bg-accent")}
                  >
                    <Icon className="size-4" /> {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Day</legend>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {days.map((d, i) => (
                  <button
                    key={d.toISOString()}
                    type="button"
                    onClick={() => setDay(i)}
                    aria-pressed={day === i}
                    className={cn("flex w-16 shrink-0 flex-col items-center rounded-lg border py-2 transition-colors", day === i ? "border-foreground bg-foreground text-background" : "hover:bg-accent")}
                  >
                    <span className="text-[0.65rem] uppercase tracking-wider opacity-70">{format(d, "EEE")}</span>
                    <span className="font-serif text-xl leading-tight">{format(d, "d")}</span>
                    <span className="text-[0.65rem] opacity-70">{format(d, "MMM")}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                Time <span className="font-normal text-muted-foreground">· {slots.length}/3 selected</span>
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {TIMES.map(([h, mi]) => {
                  const start = setMinutes(setHours(days[day]!, h), mi);
                  const slot = { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600_000).toISOString() };
                  const selected = slots.some((s) => s.starts_at === slot.starts_at);
                  return (
                    <button
                      key={`${h}:${mi}`}
                      type="button"
                      data-testid="slot-option"
                      aria-pressed={selected}
                      disabled={!selected && slots.length >= 3}
                      onClick={() => toggle(slot)}
                      className={cn(
                        "rounded-md border py-2 text-sm tabular transition-colors disabled:opacity-40",
                        selected ? "border-gold bg-gold text-ink" : "hover:border-gold/60 hover:bg-accent",
                      )}
                    >
                      {format(start, "h:mm a")}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {slots.length ? (
              <ul className="flex flex-wrap gap-2" aria-label="Selected times">
                {slots.map((s) => (
                  <li key={s.starts_at} className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs">
                    <CalendarCheckIcon className="size-3.5 text-gold-strong" />
                    {format(new Date(s.starts_at), "EEE MMM d · h:mm a")}
                    <button type="button" onClick={() => toggle(s)} aria-label="Remove time" className="rounded-full p-0.5 hover:bg-background">
                      <XIcon className="size-3" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="showing-notes">Notes for your advisor (optional)</Label>
              <Textarea id="showing-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything you'd especially like to see?" maxLength={500} />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" data-testid="submit-showing" disabled={!slots.length || m.isPending}>
                {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
                Request {slots.length > 1 ? `${slots.length} times` : "showing"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

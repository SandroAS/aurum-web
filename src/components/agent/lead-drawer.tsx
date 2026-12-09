"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarIcon, Loader2Icon, MailIcon, PhoneIcon, SendIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Lead, LeadPatch, LeadStage, Pipeline } from "@/lib/api/types";
import { formatDateTime, formatPriceShort, formatRelative } from "@/lib/format";
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, LEAD_STAGES } from "@/lib/labels";
import { moveLead } from "@/lib/pipeline";
import { qk } from "@/lib/query-keys";
import { ScoreRing } from "./score-ring";

const toLocalInput = (iso?: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

export function LeadDrawer({ leadId, onClose }: { leadId: string | null; onClose: () => void }) {
  return (
    <Sheet open={!!leadId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-lg">{leadId ? <LeadDetail leadId={leadId} /> : null}</SheetContent>
    </Sheet>
  );
}

function LeadDetail({ leadId }: { leadId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.lead(leadId), queryFn: () => api.agent.lead(leadId) });
  const listings = useQuery({ queryKey: qk.agentListings(), queryFn: () => api.agent.listings() });
  const lead = q.data;
  const [note, setNote] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [bMin, setBMin] = useState("");
  const [bMax, setBMax] = useState("");

  useEffect(() => {
    if (!lead) return;
    setTaskTitle(lead.next_task?.title ?? "");
    setTaskDue(toLocalInput(lead.next_task?.due_at));
    setBMin(lead.budget_min_cents ? String(lead.budget_min_cents / 100) : "");
    setBMax(lead.budget_max_cents ? String(lead.budget_max_cents / 100) : "");
  }, [lead]);

  const sync = (l: Lead) => {
    qc.setQueryData(qk.lead(l.id), l);
    void qc.invalidateQueries({ queryKey: qk.pipeline });
  };
  const patch = useMutation({
    mutationFn: (body: LeadPatch) => api.agent.updateLead(leadId, body),
    onMutate: (body) => {
      if (body.stage) {
        const prev = qc.getQueryData<Pipeline>(qk.pipeline);
        if (prev) qc.setQueryData(qk.pipeline, moveLead(prev, leadId, body.stage));
      }
    },
    onSuccess: (l, body) => {
      sync(l);
      toast.success(body.stage ? `Moved to ${LEAD_STAGE_LABEL[l.stage]}` : "Lead updated");
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      void qc.invalidateQueries({ queryKey: qk.pipeline });
    },
  });
  const addNote = useMutation({
    mutationFn: () => api.agent.addLeadNote(leadId, note.trim()),
    onSuccess: (l) => {
      sync(l);
      setNote("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isError) return <p className="p-6 text-sm text-destructive">{errorMessage(q.error)}</p>;
  if (!lead)
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    );

  const interested = (listings.data?.data ?? []).filter((l) => lead.interested_listing_ids.includes(l.id));

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <SheetHeader className="p-6 pb-4">
        <div className="flex items-center gap-4 pr-8">
          <ScoreRing score={lead.score} size={48} />
          <div className="min-w-0">
            <SheetTitle className="truncate text-2xl">{lead.name}</SheetTitle>
            <SheetDescription>
              {LEAD_SOURCE_LABEL[lead.source]} lead · created {formatRelative(lead.created_at)}
            </SheetDescription>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 hover:bg-accent">
            <MailIcon className="size-3.5" /> {lead.email}
          </a>
          {lead.phone ? (
            <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 hover:bg-accent">
              <PhoneIcon className="size-3.5" /> {lead.phone}
            </a>
          ) : null}
          {lead.client ? <Badge variant="gold">Aurum client</Badge> : null}
        </div>
      </SheetHeader>
      <Separator />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="lead-stage">Stage</Label>
            <Select value={lead.stage} onValueChange={(v) => patch.mutate({ stage: v as LeadStage })}>
              <SelectTrigger id="lead-stage" data-testid="lead-stage-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAD_STAGES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {LEAD_STAGE_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Budget</p>
            <p className="tabular flex h-10 items-center text-sm">
              {formatPriceShort(lead.budget_min_cents)} – {formatPriceShort(lead.budget_max_cents)}
            </p>
          </div>
        </div>

        <form
          className="grid grid-cols-[1fr_1fr_auto] items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const min = bMin ? Math.round(Number(bMin) * 100) : null;
            const max = bMax ? Math.round(Number(bMax) * 100) : null;
            if (min && max && min > max) {
              toast.error("Minimum budget is above the maximum");
              return;
            }
            patch.mutate({ budget_min_cents: min, budget_max_cents: max });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="b-min" className="text-xs">
              Min (USD)
            </Label>
            <Input id="b-min" type="number" step={100000} value={bMin} onChange={(e) => setBMin(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-max" className="text-xs">
              Max (USD)
            </Label>
            <Input id="b-max" type="number" step={100000} value={bMax} onChange={(e) => setBMax(e.target.value)} />
          </div>
          <Button type="submit" variant="outline" disabled={patch.isPending}>
            Save
          </Button>
        </form>

        <section className="space-y-3 rounded-xl border bg-muted/30 p-4">
          <h3 className="flex items-center gap-2 font-sans text-sm font-medium">
            <CalendarIcon className="size-4 text-gold-strong" /> Next task
          </h3>
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (!taskTitle.trim() || !taskDue) {
                patch.mutate({ next_task: null });
                return;
              }
              patch.mutate({ next_task: { title: taskTitle.trim(), due_at: new Date(taskDue).toISOString() } });
            }}
          >
            <Input className="sm:col-span-2" aria-label="Task title" placeholder="Schedule private tour" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
            <Input aria-label="Due" type="datetime-local" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            <Button type="submit" size="sm" className="h-10" disabled={patch.isPending}>
              {taskTitle || taskDue ? "Save task" : "Clear"}
            </Button>
          </form>
          {lead.next_task ? <p className="text-xs text-muted-foreground">Due {formatDateTime(lead.next_task.due_at)}</p> : null}
        </section>

        {interested.length ? (
          <section className="space-y-3">
            <h3 className="font-sans text-sm font-medium">Interested in</h3>
            <ul className="space-y-2">
              {interested.map((l) => (
                <li key={l.id}>
                  <Link href={`/listings/${l.slug}`} target="_blank" className="flex items-center gap-3 rounded-lg border p-2 hover:bg-accent">
                    <div className="relative h-10 w-14 shrink-0 overflow-hidden rounded bg-muted">
                      {l.media[0] ? <Image src={l.media[0].url} alt="" fill sizes="56px" className="object-cover" /> : null}
                    </div>
                    <span className="min-w-0 flex-1 truncate text-sm">{l.title}</span>
                    <span className="tabular text-xs text-muted-foreground">{formatPriceShort(l.price_cents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="space-y-3">
          <h3 className="font-sans text-sm font-medium">Notes</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim()) addNote.mutate();
            }}
            className="space-y-2"
          >
            <Textarea aria-label="New note" rows={3} placeholder="Log a call, preference or follow-up…" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!note.trim() || addNote.isPending}>
                {addNote.isPending ? <Loader2Icon className="animate-spin" /> : <SendIcon />} Add note
              </Button>
            </div>
          </form>
          <ol className="space-y-3">
            {lead.notes.map((n) => (
              <li key={n.id} className="rounded-lg border-l-2 border-gold bg-card px-3 py-2">
                <p className="text-sm">{n.body}</p>
                <p className="mt-1 text-[0.7rem] text-muted-foreground">{formatDateTime(n.created_at)}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

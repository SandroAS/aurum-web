"use client";

import { memo, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { toast } from "sonner";
import { CalendarIcon, KanbanSquareIcon, SearchIcon } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Lead, LeadStage, Pipeline } from "@/lib/api/types";
import { formatDate, formatPriceShort } from "@/lib/format";
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, LEAD_STAGES } from "@/lib/labels";
import { findLead, moveLead, resolveDropStage } from "@/lib/pipeline";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { LeadDrawer } from "./lead-drawer";
import { ScoreRing } from "./score-ring";

const STAGE_ACCENT: Partial<Record<LeadStage, string>> = {
  NEW: "bg-chart-4",
  CONTACTED: "bg-chart-2",
  QUALIFIED: "bg-chart-3",
  TOURING: "bg-chart-1",
  OFFER: "bg-gold-strong",
  UNDER_CONTRACT: "bg-warning",
  CLOSED_WON: "bg-success",
  CLOSED_LOST: "bg-muted-foreground",
};

function budget(l: Lead) {
  if (!l.budget_min_cents && !l.budget_max_cents) return "Budget TBD";
  return `${formatPriceShort(l.budget_min_cents)}–${formatPriceShort(l.budget_max_cents)}`;
}

function LeadCardBody({ lead, overlay }: { lead: Lead; overlay?: boolean }) {
  const due = lead.next_task?.due_at ? new Date(lead.next_task.due_at) : null;
  const overdue = due ? due.getTime() < Date.now() : false;
  return (
    <div className={cn("rounded-lg border bg-card p-3 text-left shadow-[0_1px_2px_rgba(20,16,8,0.05)]", overlay && "rotate-[1.5deg] shadow-2xl ring-2 ring-gold")}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{lead.name}</p>
          <p className="truncate text-xs text-muted-foreground">{LEAD_SOURCE_LABEL[lead.source]}</p>
        </div>
        <ScoreRing score={lead.score} size={32} />
      </div>
      <p className="tabular mt-2 text-sm">{budget(lead)}</p>
      {lead.next_task ? (
        <p className={cn("mt-2 flex items-center gap-1.5 truncate text-[0.7rem]", overdue ? "text-destructive" : "text-muted-foreground")}>
          <CalendarIcon className="size-3 shrink-0" aria-hidden />
          <span className="truncate">
            {lead.next_task.title} · {formatDate(lead.next_task.due_at, "MMM d")}
          </span>
        </p>
      ) : null}
    </div>
  );
}

const DraggableLead = memo(function DraggableLead({ lead, onOpen }: { lead: Lead; onOpen: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, data: { stage: lead.stage } });
  return (
    <li>
      <button
        ref={setNodeRef}
        type="button"
        data-testid="lead-card"
        data-lead-id={lead.id}
        onClick={() => onOpen(lead.id)}
        className={cn("block w-full touch-none rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", isDragging && "opacity-30")}
        aria-label={`${lead.name}, ${LEAD_STAGE_LABEL[lead.stage]}, score ${lead.score}. Press space to move, enter to open.`}
        {...attributes}
        {...listeners}
      >
        <LeadCardBody lead={lead} />
      </button>
    </li>
  );
});

function Column({ stage, count, value, leads, onOpen }: { stage: LeadStage; count: number; value: number; leads: Lead[]; onOpen: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <section
      ref={setNodeRef}
      data-testid={`pipeline-column-${stage}`}
      aria-label={`${LEAD_STAGE_LABEL[stage]} column, ${count} leads`}
      className={cn("flex w-72 shrink-0 flex-col rounded-xl border bg-muted/40 transition-colors", isOver && "border-gold bg-gold-soft/40")}
    >
      <header className="flex items-center justify-between gap-2 border-b px-3 py-3">
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", STAGE_ACCENT[stage])} aria-hidden />
          <h2 className="font-sans text-sm font-medium">{LEAD_STAGE_LABEL[stage]}</h2>
          <span className="tabular rounded-full bg-background px-1.5 text-xs text-muted-foreground">{count}</span>
        </div>
        <span className="tabular text-xs text-muted-foreground">{formatPriceShort(value)}</span>
      </header>
      <ul className="flex min-h-40 flex-1 flex-col gap-2 p-2">
        {leads.map((l) => (
          <DraggableLead key={l.id} lead={l} onOpen={onOpen} />
        ))}
        {leads.length === 0 ? <li className="flex flex-1 items-center justify-center rounded-lg border border-dashed py-8 text-xs text-muted-foreground">Drop leads here</li> : null}
      </ul>
    </section>
  );
}

export function PipelineBoard() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const query = useQuery({ queryKey: qk.pipeline, queryFn: () => api.agent.pipeline() });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const move = useMutation({
    mutationFn: ({ leadId, stage }: { leadId: string; stage: LeadStage }) => api.agent.updateLead(leadId, { stage }),
    onMutate: async ({ leadId, stage }) => {
      await qc.cancelQueries({ queryKey: qk.pipeline });
      const prev = qc.getQueryData<Pipeline>(qk.pipeline);
      if (prev) qc.setQueryData(qk.pipeline, moveLead(prev, leadId, stage));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.pipeline, ctx.prev);
      toast.error(`Couldn't move lead: ${errorMessage(e)}`);
    },
    onSuccess: (lead) => {
      toast.success(`Moved to ${LEAD_STAGE_LABEL[lead.stage]}`, { description: lead.name });
      qc.setQueryData(qk.lead(lead.id), lead);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.pipeline });
      void qc.invalidateQueries({ queryKey: qk.agentDashboard });
    },
  });

  const filtered = useMemo<Pipeline | undefined>(() => {
    if (!query.data) return undefined;
    const term = q.trim().toLowerCase();
    const order = new Map(LEAD_STAGES.map((s, i) => [s, i]));
    const stages = [...query.data.stages].sort((a, b) => (order.get(a.stage) ?? 0) - (order.get(b.stage) ?? 0));
    if (!term) return { stages };
    return { stages: stages.map((s) => ({ ...s, leads: s.leads.filter((l) => `${l.name} ${l.email}`.toLowerCase().includes(term)) })) };
  }, [query.data, q]);

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const data = qc.getQueryData<Pipeline>(qk.pipeline);
    if (!data || !e.over) return;
    const to = resolveDropStage(data, String(e.over.id));
    const lead = findLead(data, String(e.active.id));
    if (!to || !lead || lead.stage === to) return;
    move.mutate({ leadId: lead.id, stage: to });
  };

  const totals = useMemo(() => {
    const open = query.data?.stages.filter((s) => !["CLOSED_WON", "CLOSED_LOST"].includes(s.stage)) ?? [];
    return { leads: open.reduce((s, x) => s + x.count, 0), value: open.reduce((s, x) => s + x.value_cents, 0) };
  }, [query.data]);

  const activeLead = activeId && query.data ? findLead(query.data, activeId) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CRM"
        title="Pipeline"
        description={
          query.data ? (
            <>
              <span className="tabular font-medium text-foreground">{totals.leads}</span> open leads ·{" "}
              <span className="tabular font-medium text-foreground">{formatPriceShort(totals.value)}</span> in buyer budgets. Drag cards between stages, or focus a card and use space + arrow keys.
            </>
          ) : (
            "Drag leads through your pipeline."
          )
        }
        actions={
          <div className="relative w-full sm:w-72">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name or email" className="pl-9" aria-label="Filter leads" />
          </div>
        }
      />
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : !filtered ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-[480px] w-72 shrink-0 rounded-xl" />
          ))}
        </div>
      ) : filtered.stages.every((s) => s.leads.length === 0) && !q ? (
        <Card className="flex flex-col items-center gap-2 p-12 text-center">
          <KanbanSquareIcon className="size-6 text-gold-strong" />
          <p className="font-serif text-xl">No leads yet</p>
          <p className="text-sm text-muted-foreground">Inquiries, showings and private-access requests create leads automatically.</p>
        </Card>
      ) : (
        <DndContext id="pipeline-dnd" sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
            <div className="flex gap-4">
              {filtered.stages.map((s) => (
                <Column key={s.stage} stage={s.stage} count={s.count} value={s.value_cents} leads={s.leads} onOpen={setOpenId} />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22,1,0.36,1)" }}>{activeLead ? <LeadCardBody lead={activeLead} overlay /> : null}</DragOverlay>
        </DndContext>
      )}
      <LeadDrawer leadId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

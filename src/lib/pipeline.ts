import type { Lead, LeadStage, Pipeline } from "@/lib/api/types";

/**
 * Pure, immutable move used for the optimistic update when a lead card is
 * dropped on another column. Recomputes counts and values for both columns.
 */
export function moveLead(pipeline: Pipeline, leadId: string, to: LeadStage): Pipeline {
  let moved: Lead | undefined;
  const without = pipeline.stages.map((s) => {
    const idx = s.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return s;
    moved = s.leads[idx];
    return { ...s, leads: s.leads.filter((l) => l.id !== leadId) };
  });
  if (!moved || moved.stage === to) return pipeline;
  const updated: Lead = { ...moved, stage: to };
  return {
    stages: without.map((s) => {
      const leads = s.stage === to ? [updated, ...s.leads].sort((a, b) => b.score - a.score) : s.leads;
      return { ...s, leads, count: leads.length, value_cents: leads.reduce((sum, l) => sum + (l.budget_max_cents ?? 0), 0) };
    }),
  };
}

/** Resolve the stage a draggable was dropped on: either a column id or another card's id. */
export function resolveDropStage(pipeline: Pipeline, overId: string | null | undefined): LeadStage | null {
  if (!overId) return null;
  const col = pipeline.stages.find((s) => s.stage === overId);
  if (col) return col.stage;
  const owner = pipeline.stages.find((s) => s.leads.some((l) => l.id === overId));
  return owner?.stage ?? null;
}

export function findLead(pipeline: Pipeline, leadId: string) {
  for (const s of pipeline.stages) {
    const l = s.leads.find((x) => x.id === leadId);
    if (l) return l;
  }
  return undefined;
}

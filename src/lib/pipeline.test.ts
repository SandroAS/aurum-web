import { describe, expect, it } from "vitest";
import type { Lead, Pipeline } from "@/lib/api/types";
import { findLead, moveLead, resolveDropStage } from "./pipeline";

const lead = (id: string, stage: Lead["stage"], score: number, budget: number): Lead => ({
  id,
  agent_id: "a",
  client: null,
  name: id,
  email: `${id}@x.com`,
  phone: null,
  source: "INQUIRY",
  stage,
  budget_min_cents: null,
  budget_max_cents: budget,
  interested_listing_ids: [],
  score,
  notes: [],
  next_task: null,
  last_activity_at: "2026-12-01T00:00:00Z",
  created_at: "2026-11-01T00:00:00Z",
});

const pipeline: Pipeline = {
  stages: [
    { stage: "NEW", count: 2, value_cents: 300, leads: [lead("a", "NEW", 90, 100), lead("b", "NEW", 50, 200)] },
    { stage: "CONTACTED", count: 1, value_cents: 50, leads: [lead("c", "CONTACTED", 70, 50)] },
  ],
};

describe("moveLead", () => {
  it("moves a lead, updates its stage and recomputes column totals", () => {
    const next = moveLead(pipeline, "b", "CONTACTED");
    const [col0, col1] = next.stages;
    expect(col0!.leads.map((l) => l.id)).toEqual(["a"]);
    expect(col0!.count).toBe(1);
    expect(col0!.value_cents).toBe(100);
    expect(col1!.leads.map((l) => l.id)).toEqual(["c", "b"]); // sorted by score desc
    expect(col1!.count).toBe(2);
    expect(col1!.value_cents).toBe(250);
    expect(findLead(next, "b")?.stage).toBe("CONTACTED");
  });
  it("is immutable", () => {
    moveLead(pipeline, "a", "CONTACTED");
    expect(pipeline.stages[0]!.leads).toHaveLength(2);
  });
  it("is a no-op for the same column or unknown lead", () => {
    expect(moveLead(pipeline, "a", "NEW")).toBe(pipeline);
    expect(moveLead(pipeline, "zzz", "NEW")).toBe(pipeline);
  });
});

describe("resolveDropStage", () => {
  it("accepts a column id or a card id", () => {
    expect(resolveDropStage(pipeline, "CONTACTED")).toBe("CONTACTED");
    expect(resolveDropStage(pipeline, "c")).toBe("CONTACTED");
    expect(resolveDropStage(pipeline, "a")).toBe("NEW");
    expect(resolveDropStage(pipeline, null)).toBeNull();
    expect(resolveDropStage(pipeline, "nope")).toBeNull();
  });
});

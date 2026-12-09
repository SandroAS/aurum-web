import { describe, expect, it } from "vitest";
import * as labels from "./labels";

describe("labels", () => {
  it("titleCase turns API enums into readable text", () => {
    expect(labels.titleCase("UNDER_CONTRACT")).toBe("Under Contract");
    expect(labels.titleCase("")).toBe("");
  });

  it("gives every status a non-empty label and a valid badge tone", () => {
    const tones = new Set(["default", "secondary", "outline", "gold", "success", "warning", "destructive"]);
    const statusMaps = Object.entries(labels).filter(
      ([, v]) => v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((e) => typeof e === "object" && e && "tone" in e),
    );
    expect(statusMaps.length).toBeGreaterThanOrEqual(10);
    for (const [, map] of statusMaps) {
      for (const entry of Object.values(map as Record<string, { label: string; tone: string }>)) {
        expect(entry.label.trim()).not.toBe("");
        expect(tones.has(entry.tone)).toBe(true);
      }
    }
  });

  it("ordered stage lists match their label maps (kanban columns, filters)", () => {
    expect(Object.keys(labels.LEAD_STAGE_LABEL)).toEqual(labels.LEAD_STAGES);
    expect(labels.MAINTENANCE_STATUSES.every((s) => s in labels.MAINTENANCE_STATUS)).toBe(true);
    expect(labels.LEAD_STAGES.at(-2)).toBe("CLOSED_WON");
  });
});

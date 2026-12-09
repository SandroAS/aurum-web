import { describe, expect, it } from "vitest";
import { AREA_ROLES, ROLE_HOME } from "@/lib/auth/constants";
import { AREA_META, NAV } from "./nav-config";

describe("portal navigation config", () => {
  it("each area's home matches the role home and is the exact-match first link", () => {
    for (const [area, meta] of Object.entries(AREA_META)) {
      expect(AREA_ROLES.some((a) => a.prefix === meta.home)).toBe(true);
      const first = NAV[area as keyof typeof NAV][0]!.items[0]!;
      expect(first).toMatchObject({ href: meta.home, exact: true });
    }
    expect(Object.values(ROLE_HOME).sort()).toEqual(Object.values(AREA_META).map((m) => m.home).sort());
  });

  it("every link stays inside a protected area and is unique per area", () => {
    for (const sections of Object.values(NAV)) {
      const hrefs = sections.flatMap((s) => s.items.map((i) => i.href));
      expect(new Set(hrefs).size).toBe(hrefs.length);
      for (const href of hrefs) expect(AREA_ROLES.some((a) => href === a.prefix || href.startsWith(`${a.prefix}/`))).toBe(true);
    }
  });
});

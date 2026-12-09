import { describe, expect, it } from "vitest";
import { cn, initials } from "./utils";

describe("cn", () => {
  it("merges conditional classes and lets later Tailwind utilities win", () => {
    expect(cn("px-2 py-1", false && "hidden", { "text-gold": true }, "px-4")).toBe("py-1 text-gold px-4");
  });
});

describe("initials", () => {
  it.each([
    ["Charlotte Hayes", "CH"],
    ["victoria  anne sterling", "VA"],
    ["Madonna", "M"],
    ["  ", ""],
  ])("%s -> %s", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

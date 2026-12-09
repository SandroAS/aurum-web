import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Logo } from "./logo";

describe("Logo", () => {
  it("is an accessible home link with a decorative mark", () => {
    const { container } = render(<Logo />);
    const link = screen.getByRole("link", { name: "Aurum home" });
    expect(link).toHaveAttribute("href", "/");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden");
  });

  it("can point to a portal home and show its subtitle", () => {
    render(<Logo href="/broker" subtitle="Brokerage console" />);
    expect(screen.getByRole("link", { name: "Aurum home" })).toHaveAttribute("href", "/broker");
    expect(screen.getByText("Brokerage console")).toBeInTheDocument();
  });
});

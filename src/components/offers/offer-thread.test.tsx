import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { OFFERS } from "@/mocks/seed";
import { OfferThread } from "./offer-thread";

describe("<OfferThread />", () => {
  const offer = OFFERS[0]!; // buyer v1 → agent counter v2 → buyer v3

  it("renders every version in order from the buyer's perspective", () => {
    render(<OfferThread offer={offer} perspective="BUYER" />);
    const items = within(screen.getByRole("list", { name: "Negotiation history" })).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("You · initial offer");
    expect(items[1]).toHaveTextContent("Marcus Reed (listing agent) · counter-offer");
    expect(items[1]).toHaveTextContent("$24,100,000");
  });

  it("labels the agent's own moves from the agent's perspective", () => {
    render(<OfferThread offer={offer} perspective="AGENT" />);
    const items = within(screen.getByRole("list", { name: "Negotiation history" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Charlotte Hayes · initial offer");
    expect(items[1]).toHaveTextContent("You · counter-offer");
  });
});

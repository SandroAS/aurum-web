import type { ListingStatus } from "@/lib/api/types";

/** Client-side mirror of the API's listing state machine (the API remains the source of truth). */
export const LISTING_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  DRAFT: ["COMING_SOON", "ACTIVE"],
  COMING_SOON: ["ACTIVE", "OFF_MARKET", "DRAFT"],
  ACTIVE: ["UNDER_CONTRACT", "OFF_MARKET"],
  UNDER_CONTRACT: ["ACTIVE", "SOLD"],
  SOLD: [],
  OFF_MARKET: ["ACTIVE", "DRAFT"],
};

export const TRANSITION_VERB: Record<ListingStatus, string> = {
  DRAFT: "Move to draft",
  COMING_SOON: "Mark coming soon",
  ACTIVE: "Publish as active",
  UNDER_CONTRACT: "Mark under contract",
  SOLD: "Mark sold",
  OFF_MARKET: "Take off market",
};

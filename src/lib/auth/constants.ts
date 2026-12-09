import type { Role } from "@/lib/api/types";

export const ACCESS_COOKIE = "aurum_at";
export const REFRESH_COOKIE = "aurum_rt";
/** Non-secret session hints (id, name, role) used for routing and the header. Still httpOnly. */
export const SESSION_COOKIE = "aurum_session";

export const ROLE_HOME: Record<Role, string> = {
  CLIENT: "/account",
  AGENT: "/agent",
  BROKER_ADMIN: "/broker",
  PROPERTY_MANAGER: "/manage",
};

/** Which roles may enter each protected area (enforced by middleware; the API enforces again). */
export const AREA_ROLES: { prefix: string; roles: Role[] }[] = [
  { prefix: "/account", roles: ["CLIENT"] },
  { prefix: "/agent", roles: ["AGENT", "BROKER_ADMIN"] },
  { prefix: "/broker", roles: ["BROKER_ADMIN"] },
  { prefix: "/manage", roles: ["PROPERTY_MANAGER"] },
];

export const ROLE_LABEL: Record<Role, string> = {
  CLIENT: "Client",
  AGENT: "Agent",
  BROKER_ADMIN: "Broker admin",
  PROPERTY_MANAGER: "Property manager",
};

export const DEMO_ACCOUNTS = [
  { email: "client@aurum.dev", name: "Charlotte Hayes", role: "CLIENT" as Role, blurb: "Buyer — favorites, offers in negotiation, a deal in escrow" },
  { email: "tenant@aurum.dev", name: "Daniel Brooks", role: "CLIENT" as Role, blurb: "Tenant — lease, rent invoices, maintenance requests" },
  { email: "olivia@aurum.dev", name: "Olivia Laurent", role: "AGENT" as Role, blurb: "Agent — listings, showings, CRM pipeline, offers" },
  { email: "broker@aurum.dev", name: "Victoria Sterling", role: "BROKER_ADMIN" as Role, blurb: "Broker admin — GCI, commissions, ledger, webhooks" },
  { email: "manager@aurum.dev", name: "James Whitmore", role: "PROPERTY_MANAGER" as Role, blurb: "Property manager — rent roll, leases, maintenance" },
];
export const DEMO_PASSWORD = "Aurum!2026";

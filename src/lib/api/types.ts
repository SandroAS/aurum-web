/**
 * Domain types for the Aurum API v1 (docs/API_CONTRACT.md in aurum-api).
 *
 * Every resource type is derived from `schema.gen.ts`, which `npm run api:types`
 * generates from the backend's OpenAPI document. Nothing here restates a field
 * by hand, so a contract change shows up as a type error at the call site
 * instead of silent drift. Only small UI conveniences (enum aliases, the
 * webhook event catalog) live here.
 */
import type { components, operations } from "./schema.gen";

type S = components["schemas"];
type Item<P extends { data: readonly unknown[] }> = P["data"][number];

export type UUID = string;
/** RFC 3339 UTC timestamp */
export type ISODate = string;
/** Integer cents, USD */
export type Cents = number;

export interface Paginated<T> {
  data: T[];
  next_cursor: string | null;
  total?: number;
}

export type ApiErrorCode =
  | "validation_error"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid_state"
  | "rate_limited"
  | "payment_error"
  | "internal_error";
export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; details?: Record<string, unknown> };
}

// ---------------------------------------------------------------- users
export type User = S["UserDto"];
export type Role = User["role"];
export type OrganizationSummary = NonNullable<User["organization"]>;
export type OrganizationType = OrganizationSummary["type"];
export type AgentProfile = NonNullable<User["agent_profile"]>;
/** Public agent card (GET /agents) */
export type AgentPublic = Item<S["AgentPageDto"]>;
/** GET /agents/{slug} */
export type AgentWithListings = S["AgentDetailDto"];
export type UserSummary = S["ShowingDto"]["client"];
export type AuthTokens = S["AuthTokensDto"];
export type AuthResponse = S["AuthResponseDto"];

// ---------------------------------------------------------------- listings
export type Listing = S["ListingDto"];
export type ListingStatus = Listing["status"];
export type ListingKind = Listing["kind"];
export type ListingVisibility = Listing["visibility"];
export type PropertyType = Listing["property_type"];
export type Media = Listing["media"][number];
export type MediaKind = Media["kind"];
export type OpenHouse = Listing["open_houses"][number];
export type Address = Listing["address"];
export type ListingAgent = Listing["agent"];
export type Geo = NonNullable<Listing["location"]>;
/** The viewer's own private-access request, embedded in a listing. */
export type ListingPrivateAccess = NonNullable<Listing["private_access"]>;

/** Shape used inside other resources (showings, offers, deals). */
export type ListingSummary = S["ShowingDto"]["listing"];

export type ListingQuery = NonNullable<operations["CatalogController_search"]["parameters"]["query"]>;
export type ListingSort = NonNullable<ListingQuery["sort"]>;
/** Statuses a public search may filter on. */
export type SearchableStatus = NonNullable<ListingQuery["status"]>[number];

export type MapPoint = Item<S["MapDto"]>;
export type ComparablesResponse = S["ComparablesDto"];
export type Comparable = Item<ComparablesResponse>;
export type Neighborhood = S["NeighborhoodDto"];
export type InquiryInput = S["InquiryDto"];

// ---------------------------------------------------------------- client
export type SavedSearchFilters = NonNullable<S["CreateSavedSearchDto"]["filters"]>;
/** Filters are stored exactly as they were submitted, i.e. `SavedSearchFilters`. */
export type SavedSearch = Omit<S["SavedSearchDto"], "filters"> & { filters: SavedSearchFilters };
export type AlertFrequency = SavedSearch["alert_frequency"];

export type ShowingRequest = S["ShowingDto"];
export type Slot = ShowingRequest["requested_slots"][number];
export type ShowingStatus = ShowingRequest["status"];
export type ShowingKind = ShowingRequest["kind"];
export type ShowingInput = S["RequestShowingDto"];

export type PrivateAccessRequest = S["PrivateAccessDto"];
export type PrivateAccessStatus = PrivateAccessRequest["status"];

export type Offer = S["OfferDto"];
export type OfferTerms = Offer["current"];
export type Financing = OfferTerms["financing"];
export type Contingency = OfferTerms["contingencies"][number];
export type OfferStatus = Offer["status"];
export type OfferHistoryEntry = Offer["history"][number];

export type Deal = S["DealDto"];
export type DealStatus = Deal["status"];
export type EarnestStatus = Deal["earnest_money"]["status"];
export type Milestone = Deal["milestones"][number];
export type MilestoneKey = Milestone["key"];
export type MilestoneStatus = Milestone["status"];
export type DealDocument = Deal["documents"][number];
export type CommissionSplit = Deal["commission"]["splits"][number];
/** Earnest money / rent payment start. `status` is the payment-intent status. */
export type PaymentIntentResponse = S["PaymentStartDto"];

// ---------------------------------------------------------------- rentals
export type ManagedProperty = S["ManagedPropertyDto"];
export type Unit = ManagedProperty["units"][number];
export type UnitStatus = Unit["status"];
export type Lease = S["LeaseDto"];
export type LeaseStatus = Lease["status"];
export type RentInvoice = Item<S["RentInvoicePageDto"]>;
export type RentInvoiceStatus = RentInvoice["status"];
export type ManagedPropertyInput = S["PropertyDto"];
export type UnitInput = S["UnitInDto"];
export type LeaseInput = S["LeaseInDto"];
export type MaintenanceRequest = S["MaintenanceDto"];
export type MaintenanceCategory = MaintenanceRequest["category"];
export type MaintenancePriority = MaintenanceRequest["priority"];
export type MaintenanceStatus = MaintenanceRequest["status"];
export type MaintenanceInput = S["MaintenanceInDto"];
export type OwnerStatement = S["OwnerStatementDto"];
export type OwnerStatementLine = OwnerStatement["lines"][number];

// ---------------------------------------------------------------- notifications
export type Notification = Item<S["NotificationPageDto"]>;

// ---------------------------------------------------------------- agent workspace
export type AgentDashboard = S["AgentDashboardDto"];
export type ActivityItem = AgentDashboard["recent_activity"][number];
export type UpcomingShowing = AgentDashboard["upcoming_showings"][number];
export type HotLead = AgentDashboard["hot_leads"][number];

export type Lead = S["LeadDto"];
export type LeadSource = Lead["source"];
export type LeadStage = Lead["stage"];
export type LeadNote = Lead["notes"][number];
export type LeadPatch = S["UpdateLeadDto"];
export type Pipeline = S["PipelineDto"];

export type ListingInsights = S["ListingInsightsDto"];
export type ListingCreateInput = S["CreateListingDto"];
export type ListingInput = S["UpdateListingDto"];

// ---------------------------------------------------------------- brokerage
export type BrokerOverview = S["BrokerOverviewDto"];
export type BrokerAgent = Item<S["BrokerAgentPageDto"]>;
export type CommissionsResponse = S["CommissionsDto"];
export type CommissionPosting = Item<CommissionsResponse>;

export type LedgerAccount = Item<S["LedgerAccountPageDto"]>;
export type LedgerAccountKind = LedgerAccount["kind"];
export type LedgerEntry = Item<S["LedgerEntryPageDto"]>;

// ---------------------------------------------------------------- property management
export type PmOverview = S["PmOverviewDto"];

// ---------------------------------------------------------------- integrations
export type WebhookEndpoint = Item<S["WebhookEndpointPageDto"]>;
export type WebhookDelivery = Item<S["WebhookDeliveryPageDto"]>;
export type WebhookDeliveryStatus = WebhookDelivery["status"];

/** Event types an endpoint can subscribe to (mirrors aurum-api `WEBHOOK_EVENT_TYPES`; `*` = all). */
export const WEBHOOK_EVENTS = [
  "listing.published",
  "listing.updated",
  "listing.price_changed",
  "listing.status_changed",
  "lead.created",
  "showing.requested",
  "showing.confirmed",
  "private_access.requested",
  "offer.submitted",
  "offer.countered",
  "offer.accepted",
  "deal.created",
  "deal.earnest_money_held",
  "deal.closed",
  "rent_invoice.paid",
  "maintenance.created",
] as const;

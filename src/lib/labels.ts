import type {
  DealStatus,
  EarnestStatus,
  LeadSource,
  LeadStage,
  LeaseStatus,
  ListingStatus,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
  MilestoneKey,
  OfferStatus,
  PropertyType,
  RentInvoiceStatus,
  ShowingStatus,
  UnitStatus,
  WebhookDeliveryStatus,
  LedgerAccountKind,
} from "@/lib/api/types";

export type Tone = "default" | "secondary" | "outline" | "gold" | "success" | "warning" | "destructive";

export const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split("_")
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  SINGLE_FAMILY: "Single family",
  CONDO: "Condo",
  PENTHOUSE: "Penthouse",
  ESTATE: "Estate",
  VILLA: "Villa",
  TOWNHOUSE: "Townhouse",
  LAND: "Land",
};

/** Plural form used in generated names ("Malibu · villas · 4+ beds"). */
export const PROPERTY_TYPE_PLURAL: Record<PropertyType, string> = {
  SINGLE_FAMILY: "single-family homes",
  CONDO: "condos",
  PENTHOUSE: "penthouses",
  ESTATE: "estates",
  VILLA: "villas",
  TOWNHOUSE: "townhouses",
  LAND: "land",
};

export const LISTING_STATUS: Record<ListingStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: "Draft", tone: "outline" },
  COMING_SOON: { label: "Coming soon", tone: "gold" },
  ACTIVE: { label: "Active", tone: "success" },
  UNDER_CONTRACT: { label: "Under contract", tone: "warning" },
  SOLD: { label: "Sold", tone: "secondary" },
  OFF_MARKET: { label: "Off market", tone: "outline" },
};

export const SHOWING_STATUS: Record<ShowingStatus, { label: string; tone: Tone }> = {
  REQUESTED: { label: "Requested", tone: "gold" },
  CONFIRMED: { label: "Confirmed", tone: "success" },
  RESCHEDULED: { label: "New times proposed", tone: "warning" },
  DECLINED: { label: "Declined", tone: "destructive" },
  CANCELED: { label: "Canceled", tone: "outline" },
  COMPLETED: { label: "Completed", tone: "secondary" },
};

export const OFFER_STATUS: Record<OfferStatus, { label: string; tone: Tone }> = {
  SUBMITTED: { label: "Submitted", tone: "gold" },
  COUNTERED: { label: "Countered", tone: "warning" },
  ACCEPTED: { label: "Accepted", tone: "success" },
  REJECTED: { label: "Rejected", tone: "destructive" },
  WITHDRAWN: { label: "Withdrawn", tone: "outline" },
  EXPIRED: { label: "Expired", tone: "outline" },
};

export const DEAL_STATUS: Record<DealStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Open", tone: "gold" },
  IN_ESCROW: { label: "In escrow", tone: "warning" },
  CLEAR_TO_CLOSE: { label: "Clear to close", tone: "success" },
  CLOSED: { label: "Closed", tone: "secondary" },
  CANCELED: { label: "Canceled", tone: "destructive" },
};

export const EARNEST_STATUS: Record<EarnestStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Awaiting funds", tone: "gold" },
  PROCESSING: { label: "Processing", tone: "warning" },
  HELD: { label: "Held in escrow", tone: "success" },
  RELEASED: { label: "Released", tone: "secondary" },
  REFUNDED: { label: "Refunded", tone: "outline" },
  FAILED: { label: "Failed", tone: "destructive" },
};

export const MILESTONE_LABEL: Record<MilestoneKey, string> = {
  EARNEST_MONEY: "Earnest money",
  INSPECTION: "Inspection",
  APPRAISAL: "Appraisal",
  FINANCING: "Financing",
  TITLE: "Title",
  FINAL_WALKTHROUGH: "Final walkthrough",
  CLOSING: "Closing",
};

export const LEAD_STAGES: LeadStage[] = ["NEW", "CONTACTED", "QUALIFIED", "TOURING", "OFFER", "UNDER_CONTRACT", "CLOSED_WON", "CLOSED_LOST"];
export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  TOURING: "Touring",
  OFFER: "Offer",
  UNDER_CONTRACT: "Under contract",
  CLOSED_WON: "Closed · won",
  CLOSED_LOST: "Closed · lost",
};
export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  INQUIRY: "Inquiry",
  SHOWING: "Showing",
  OPEN_HOUSE: "Open house",
  REFERRAL: "Referral",
  PRIVATE_ACCESS: "Private access",
  MANUAL: "Manual",
};

export const LEASE_STATUS: Record<LeaseStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: "Draft", tone: "outline" },
  ACTIVE: { label: "Active", tone: "success" },
  ENDED: { label: "Ended", tone: "secondary" },
};
export const UNIT_STATUS: Record<UnitStatus, { label: string; tone: Tone }> = {
  VACANT: { label: "Vacant", tone: "gold" },
  OCCUPIED: { label: "Occupied", tone: "success" },
  MAINTENANCE: { label: "Maintenance", tone: "warning" },
};
export const INVOICE_STATUS: Record<RentInvoiceStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Open", tone: "gold" },
  PROCESSING: { label: "Processing", tone: "warning" },
  PAID: { label: "Paid", tone: "success" },
  OVERDUE: { label: "Overdue", tone: "destructive" },
  VOID: { label: "Void", tone: "outline" },
};
export const MAINTENANCE_STATUS: Record<MaintenanceStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Open", tone: "gold" },
  ASSIGNED: { label: "Assigned", tone: "secondary" },
  IN_PROGRESS: { label: "In progress", tone: "warning" },
  RESOLVED: { label: "Resolved", tone: "success" },
  CLOSED: { label: "Closed", tone: "outline" },
};
export const MAINTENANCE_STATUSES: MaintenanceStatus[] = ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];
export const PRIORITY: Record<MaintenancePriority, { label: string; tone: Tone }> = {
  LOW: { label: "Low", tone: "outline" },
  NORMAL: { label: "Normal", tone: "secondary" },
  HIGH: { label: "High", tone: "warning" },
  EMERGENCY: { label: "Emergency", tone: "destructive" },
};
export const CATEGORY_LABEL: Record<MaintenanceCategory, string> = {
  PLUMBING: "Plumbing",
  ELECTRICAL: "Electrical",
  HVAC: "HVAC",
  APPLIANCE: "Appliance",
  GENERAL: "General",
  POOL: "Pool",
  SECURITY: "Security",
};
export const DELIVERY_STATUS: Record<WebhookDeliveryStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Pending", tone: "gold" },
  SUCCEEDED: { label: "Delivered", tone: "success" },
  FAILED: { label: "Retrying", tone: "warning" },
  DEAD: { label: "Dead-lettered", tone: "destructive" },
};
export const LEDGER_KIND_LABEL: Record<LedgerAccountKind, string> = {
  ESCROW: "Escrow",
  COMMISSION_RECEIVABLE: "Commission receivable",
  AGENT_PAYABLE: "Agent payable",
  BROKERAGE_REVENUE: "Brokerage revenue",
  RENT_RECEIVABLE: "Rent receivable",
  OWNER_PAYABLE: "Owner payable",
  PM_FEE_REVENUE: "PM fee revenue",
  CASH: "Cash",
};

import createClient, { type Client } from "openapi-fetch";
import { ApiError } from "./errors";
import type { paths } from "./schema.gen";
import type * as T from "./types";

export type RawClient = Client<paths>;

interface FetchResult<D> {
  data?: D;
  error?: unknown;
  response: Response;
}

async function unwrap<D>(p: Promise<FetchResult<D>>): Promise<D> {
  let r: FetchResult<D>;
  try {
    r = await p;
  } catch (e) {
    throw new ApiError(0, undefined, e instanceof Error ? e.message : "Network error");
  }
  if (!r.response.ok) throw new ApiError(r.response.status, r.error as T.ApiErrorBody | undefined);
  return r.data as D;
}

const listOf = <X,>(r: X[] | { data: X[] }): X[] => (Array.isArray(r) ? r : r.data);

const idem = () => ({ "Idempotency-Key": crypto.randomUUID() });

/**
 * Typed Aurum API client. The same factory serves the browser (baseUrl
 * `/api/proxy`, cookies attached by the BFF) and the server (baseUrl
 * `API_URL`, bearer attached from the httpOnly cookie).
 */
export function createAurumClient(options: { baseUrl: string; fetch?: (req: Request) => Promise<Response>; headers?: Record<string, string> }) {
  const raw = createClient<paths>({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    headers: options.headers,
    querySerializer: { array: { style: "form", explode: true } },
  });
  const id = (v: string) => ({ params: { path: { id: v } } });

  return {
    raw,
    auth: {
      me: () => unwrap(raw.GET("/me")),
      updateMe: (body: Partial<Pick<T.User, "name" | "phone" | "avatar_url">>) => unwrap(raw.PATCH("/me", { body })),
    },
    listings: {
      search: (query: T.ListingQuery = {}) => unwrap(raw.GET("/listings", { params: { query } })),
      map: (query: T.ListingQuery = {}) => unwrap(raw.GET("/listings/map", { params: { query } })),
      get: (idOrSlug: string) => unwrap(raw.GET("/listings/{idOrSlug}", { params: { path: { idOrSlug } } })),
      comparables: (listingId: string) => unwrap(raw.GET("/listings/{id}/comparables", id(listingId))),
      inquire: (listingId: string, body: T.InquiryInput) => unwrap(raw.POST("/listings/{id}/inquiries", { ...id(listingId), body })),
      requestShowing: (listingId: string, body: T.ShowingInput) => unwrap(raw.POST("/listings/{id}/showings", { ...id(listingId), body })),
      requestPrivateAccess: (listingId: string, message: string) =>
        unwrap(raw.POST("/listings/{id}/private-access", { ...id(listingId), body: { message } })),
      signNda: (requestId: string, full_name: string) => unwrap(raw.POST("/private-access/{id}/sign-nda", { ...id(requestId), body: { full_name } })),
      makeOffer: (listingId: string, body: T.OfferTerms & { message?: string }, idempotencyKey?: string) =>
        unwrap(
          raw.POST("/listings/{id}/offers", {
            params: { path: { id: listingId }, header: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : idem() },
            body,
          }),
        ),
    },
    catalog: {
      // The contract leaves these as bare arrays; accept the paginated envelope too.
      neighborhoods: async () => listOf(await unwrap(raw.GET("/neighborhoods"))),
      agents: async () => listOf(await unwrap(raw.GET("/agents"))),
      agent: (slug: string) => unwrap(raw.GET("/agents/{slug}", { params: { path: { slug } } })),
    },
    me: {
      favorites: () => unwrap(raw.GET("/me/favorites")),
      addFavorite: (listingId: string) => unwrap(raw.PUT("/me/favorites/{listingId}", { params: { path: { listingId } } })),
      removeFavorite: (listingId: string) => unwrap(raw.DELETE("/me/favorites/{listingId}", { params: { path: { listingId } } })),
      savedSearches: () => unwrap(raw.GET("/me/saved-searches")),
      saveSearch: (body: Pick<T.SavedSearch, "name" | "filters" | "alert_frequency">) => unwrap(raw.POST("/me/saved-searches", { body })),
      deleteSavedSearch: (searchId: string) => unwrap(raw.DELETE("/me/saved-searches/{id}", id(searchId))),
      showings: () => unwrap(raw.GET("/me/showings")),
      offers: () => unwrap(raw.GET("/me/offers")),
      deals: () => unwrap(raw.GET("/me/deals")),
      leases: () => unwrap(raw.GET("/me/leases")),
      setAutopay: (leaseId: string, autopay: boolean) => unwrap(raw.PATCH("/me/leases/{id}", { ...id(leaseId), body: { autopay } })),
      rentInvoices: () => unwrap(raw.GET("/me/rent-invoices")),
      payRent: (invoiceId: string, idempotencyKey?: string) =>
        unwrap(raw.POST("/rent-invoices/{id}/pay", { params: { path: { id: invoiceId }, header: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : idem() } })),
      maintenance: () => unwrap(raw.GET("/me/maintenance-requests")),
      createMaintenance: (body: T.MaintenanceInput) => unwrap(raw.POST("/me/maintenance-requests", { body })),
      notifications: () => unwrap(raw.GET("/me/notifications")),
      markRead: (ids: string[] | "all") => unwrap(raw.POST("/me/notifications/read", { body: { ids } })),
    },
    offers: {
      counter: (offerId: string, terms: T.OfferTerms, message?: string) => unwrap(raw.POST("/offers/{id}/counter", { ...id(offerId), body: { terms, message } })),
      accept: (offerId: string) => unwrap(raw.POST("/offers/{id}/accept", id(offerId))),
      withdraw: (offerId: string) => unwrap(raw.POST("/offers/{id}/withdraw", id(offerId))),
      reject: (offerId: string) => unwrap(raw.POST("/offers/{id}/reject", id(offerId))),
    },
    deals: {
      get: (dealId: string) => unwrap(raw.GET("/deals/{id}", id(dealId))),
      payEarnestMoney: (dealId: string, idempotencyKey?: string) =>
        unwrap(raw.POST("/deals/{id}/earnest-money", { params: { path: { id: dealId }, header: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : idem() } })),
      signDocument: (dealId: string, docId: string, full_name: string) =>
        unwrap(raw.POST("/deals/{id}/documents/{docId}/sign", { params: { path: { id: dealId, docId } }, body: { full_name } })),
      setMilestone: (dealId: string, key: T.MilestoneKey, status: T.MilestoneStatus) =>
        unwrap(raw.POST("/deals/{id}/milestones/{key}", { params: { path: { id: dealId, key } }, body: { status } })),
      addDocument: (dealId: string, body: { name: string; kind: string; url: string }) => unwrap(raw.POST("/deals/{id}/documents", { ...id(dealId), body })),
      close: (dealId: string, final_price_cents?: number) => unwrap(raw.POST("/deals/{id}/close", { ...id(dealId), body: { final_price_cents } })),
    },
    agent: {
      dashboard: () => unwrap(raw.GET("/agent/dashboard")),
      listings: (status?: T.ListingStatus) => unwrap(raw.GET("/agent/listings", { params: { query: { status } } })),
      createListing: (body: T.ListingCreateInput) => unwrap(raw.POST("/agent/listings", { body })),
      updateListing: (listingId: string, body: T.ListingInput) => unwrap(raw.PATCH("/agent/listings/{id}", { ...id(listingId), body })),
      setListingStatus: (listingId: string, status: T.ListingStatus) => unwrap(raw.POST("/agent/listings/{id}/status", { ...id(listingId), body: { status } })),
      addMedia: (listingId: string, body: { kind: T.MediaKind; url: string; caption?: string }) =>
        unwrap(raw.POST("/agent/listings/{id}/media", { ...id(listingId), body })),
      deleteMedia: (listingId: string, mediaId: string) =>
        unwrap(raw.DELETE("/agent/listings/{id}/media/{mediaId}", { params: { path: { id: listingId, mediaId } } })),
      addOpenHouse: (listingId: string, body: Omit<T.OpenHouse, "id">) => unwrap(raw.POST("/agent/listings/{id}/open-houses", { ...id(listingId), body })),
      insights: (listingId: string) => unwrap(raw.GET("/agent/listings/{id}/insights", id(listingId))),
      showings: (status?: T.ShowingStatus) => unwrap(raw.GET("/agent/showings", { params: { query: { status } } })),
      confirmShowing: (showingId: string, slot: T.Slot) => unwrap(raw.POST("/showings/{id}/confirm", { ...id(showingId), body: { slot } })),
      rescheduleShowing: (showingId: string, slots: T.Slot[]) => unwrap(raw.POST("/showings/{id}/reschedule", { ...id(showingId), body: { slots } })),
      declineShowing: (showingId: string, reason?: string) => unwrap(raw.POST("/showings/{id}/decline", { ...id(showingId), body: { reason } })),
      completeShowing: (showingId: string, feedback?: { rating: number; comment: string }) =>
        unwrap(raw.POST("/showings/{id}/complete", { ...id(showingId), body: { feedback } })),
      leads: (query: { stage?: T.LeadStage; q?: string } = {}) => unwrap(raw.GET("/agent/leads", { params: { query } })),
      lead: (leadId: string) => unwrap(raw.GET("/agent/leads/{id}", id(leadId))),
      updateLead: (leadId: string, body: T.LeadPatch) => unwrap(raw.PATCH("/agent/leads/{id}", { ...id(leadId), body })),
      addLeadNote: (leadId: string, body: string) => unwrap(raw.POST("/agent/leads/{id}/notes", { ...id(leadId), body: { body } })),
      pipeline: () => unwrap(raw.GET("/agent/pipeline")),
      privateAccess: (status?: T.PrivateAccessStatus) => unwrap(raw.GET("/agent/private-access", { params: { query: { status } } })),
      approveAccess: (requestId: string) => unwrap(raw.POST("/private-access/{id}/approve", id(requestId))),
      denyAccess: (requestId: string) => unwrap(raw.POST("/private-access/{id}/deny", id(requestId))),
      offers: (status?: T.OfferStatus) => unwrap(raw.GET("/agent/offers", { params: { query: { status } } })),
      deals: () => unwrap(raw.GET("/agent/deals")),
    },
    broker: {
      overview: () => unwrap(raw.GET("/broker/overview")),
      agents: () => unwrap(raw.GET("/broker/agents")),
      inviteAgent: (body: { name: string; email: string; title: string; commission_split_bps: number }) => unwrap(raw.POST("/broker/agents", { body })),
      updateAgent: (agentId: string, body: { commission_split_bps?: number; active?: boolean }) =>
        unwrap(raw.PATCH("/broker/agents/{id}", { ...id(agentId), body })),
      commissions: (period?: string) => unwrap(raw.GET("/broker/commissions", { params: { query: { period } } })),
    },
    ledger: {
      accounts: () => unwrap(raw.GET("/ledger/accounts")),
      entries: (accountId: string, cursor?: string) =>
        unwrap(raw.GET("/ledger/accounts/{id}/entries", { params: { path: { id: accountId }, query: { cursor, limit: 50 } } })),
    },
    pm: {
      overview: () => unwrap(raw.GET("/pm/overview")),
      properties: () => unwrap(raw.GET("/pm/properties")),
      property: (propertyId: string) => unwrap(raw.GET("/pm/properties/{id}", id(propertyId))),
      createProperty: (body: T.ManagedPropertyInput) => unwrap(raw.POST("/pm/properties", { body })),
      addUnit: (propertyId: string, body: T.UnitInput) => unwrap(raw.POST("/pm/properties/{id}/units", { ...id(propertyId), body })),
      leases: () => unwrap(raw.GET("/pm/leases")),
      createLease: (body: T.LeaseInput) =>
        unwrap(raw.POST("/pm/leases", { body })),
      activateLease: (leaseId: string) => unwrap(raw.POST("/pm/leases/{id}/activate", id(leaseId))),
      endLease: (leaseId: string) => unwrap(raw.POST("/pm/leases/{id}/end", id(leaseId))),
      invoices: (query: { status?: T.RentInvoiceStatus; period?: string } = {}) => unwrap(raw.GET("/pm/rent-invoices", { params: { query } })),
      generateInvoices: (period: string) => unwrap(raw.POST("/pm/rent-invoices/generate", { body: { period } })),
      maintenance: (status?: T.MaintenanceStatus) => unwrap(raw.GET("/pm/maintenance", { params: { query: { status } } })),
      updateMaintenance: (requestId: string, body: Partial<Pick<T.MaintenanceRequest, "status" | "vendor" | "cost_cents" | "priority">>) =>
        unwrap(raw.PATCH("/pm/maintenance/{id}", { ...id(requestId), body })),
      ownerStatement: (query: { property_id: string; period: string }) => unwrap(raw.GET("/pm/owner-statements", { params: { query } })),
    },
    integrations: {
      endpoints: () => unwrap(raw.GET("/integrations/webhook-endpoints")),
      createEndpoint: (body: { url: string; events: string[] }) => unwrap(raw.POST("/integrations/webhook-endpoints", { body })),
      deliveries: (status?: T.WebhookDeliveryStatus) => unwrap(raw.GET("/integrations/webhook-deliveries", { params: { query: { status } } })),
      retryDelivery: (deliveryId: string) => unwrap(raw.POST("/integrations/webhook-deliveries/{id}/retry", id(deliveryId))),
    },
  };
}

export type AurumClient = ReturnType<typeof createAurumClient>;

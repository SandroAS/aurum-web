/**
 * MSW request handlers implementing docs/API_CONTRACT.md against an in-memory
 * world. Used by Vitest (setupServer) and by the BFF in mock mode
 * (NEXT_PUBLIC_API_MOCKING=true), where requests are resolved in-process with
 * `getResponse` so server components, route handlers and the browser all see
 * the same data without a running backend.
 */
import { http, HttpResponse, delay, type HttpHandler } from "msw";
import type {
  BrokerAgent,
  Deal,
  Lead,
  LeadStage,
  Listing,
  ListingQuery,
  ListingSort,
  MaintenanceRequest,
  Offer,
  OfferTerms,
  RentInvoice,
  SavedSearchFilters,
  ShowingRequest,
  User,
} from "@/lib/api/types";
import { db } from "./db";
import { CLIENT, DEMO_PASSWORD, NEIGHBORHOOD_COVERS, NOW, listingSummary, summary, uid } from "./seed";

const BASE = "*/api/v1";

// ------------------------------------------------------------------ token helpers
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function mockToken(user: Pick<User, "id" | "role">, typ: "access" | "refresh", ttlSec: number) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: user.id, role: user.role, typ, iat: now, exp: now + ttlSec, jti: crypto.randomUUID() })}.mock`;
}
function decode(token: string): { sub: string; role: string; typ: string; exp: number } | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
function issue(user: User) {
  // Long-lived in mock mode so demos never hit refresh; the refresh path is still implemented.
  const refresh = mockToken(user, "refresh", 7 * 86400);
  db().refreshTokens.add(refresh);
  return { access_token: mockToken(user, "access", 12 * 3600), refresh_token: refresh };
}

// ------------------------------------------------------------------ response helpers
const err = (status: number, code: string, message: string, details?: Record<string, unknown>) =>
  HttpResponse.json({ error: { code, message, ...(details ? { details } : {}) } }, { status });
const notFound = (what = "Resource") => err(404, "not_found", `${what} not found`);
const forbidden = () => err(403, "forbidden", "You do not have access to this resource");

function currentUser(request: Request): User | null {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const claims = decode(auth.slice(7));
  if (!claims || claims.typ !== "access" || claims.exp * 1000 < Date.now()) return null;
  return db().users.find((u) => u.id === claims.sub) ?? null;
}
type Guarded = { user: User } | { res: Response };
function requireUser(request: Request, roles?: User["role"][]): Guarded {
  const user = currentUser(request);
  if (!user) return { res: err(401, "unauthorized", "Authentication required") };
  if (roles && !roles.includes(user.role)) return { res: forbidden() };
  return { user };
}
async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}
function paginate<T>(items: T[], url: URL, defaultLimit = 20) {
  const limit = Math.min(100, Number(url.searchParams.get("limit") ?? defaultLimit) || defaultLimit);
  const cursor = url.searchParams.get("cursor");
  const offset = cursor ? Number(Buffer.from(cursor, "base64url").toString()) || 0 : 0;
  const data = items.slice(offset, offset + limit);
  const next = offset + limit < items.length ? Buffer.from(String(offset + limit)).toString("base64url") : null;
  return { data, next_cursor: next, total: items.length };
}
async function idempotent(request: Request, user: User, compute: () => Promise<Response> | Response) {
  const key = request.headers.get("idempotency-key");
  const store = db().idempotency;
  const k = key ? `${user.id}:${new URL(request.url).pathname}:${key}` : null;
  if (k && store.has(k)) {
    const cached = store.get(k) as { status: number; body: unknown };
    return HttpResponse.json(cached.body as Record<string, unknown>, { status: cached.status, headers: { "Idempotent-Replayed": "true" } });
  }
  const res = await compute();
  if (k && res.ok) store.set(k, { status: res.status, body: await res.clone().json() });
  return res;
}
const notify = (userId: string, title: string, body: string, link: string | null, kind = "info") => {
  const list = (db().notifications[userId] ??= []);
  list.unshift({ id: uid(19), kind, title, body, link, read_at: null, created_at: new Date().toISOString() });
};

// ------------------------------------------------------------------ listing visibility
function hasPrivateAccess(user: User | null, listing: Listing) {
  if (!user) return false;
  if (user.role !== "CLIENT") return true;
  return db().privateAccess.some((p) => p.listing_id === listing.id && p.client_id === user.id && p.status === "APPROVED");
}
function present(listing: Listing, user: User | null): Listing {
  const isStaff = user && user.role !== "CLIENT";
  const fav = user ? db().favorites[user.id]?.has(listing.id) ?? false : false;
  const base: Listing = { ...listing, is_favorite: fav, stats: isStaff ? listing.stats : null, teaser: false };
  if (listing.visibility !== "PRIVATE_EXCLUSIVE") return base;
  const request = user ? db().privateAccess.find((p) => p.listing_id === listing.id && p.client_id === user.id) ?? null : null;
  const access = request && { id: request.id, status: request.status, nda_signed: request.nda_signed };
  if (hasPrivateAccess(user, listing)) return { ...base, private_access: access };
  return {
    ...base,
    teaser: true,
    private_access: access,
    price_cents: null,
    price_per_sqft_cents: null,
    description: "",
    address: { ...listing.address, line1: null, zip: null },
    location: null,
    mls_id: null,
    media: listing.media.slice(0, 1),
    features: [],
    amenities: [],
    open_houses: [],
    tax_cents_yearly: null,
    hoa_cents_monthly: null,
  };
}

function parseListingQuery(url: URL): ListingQuery {
  const sp = url.searchParams;
  const arr = (k: string) => [...sp.getAll(k), ...sp.getAll(`${k}[]`)].flatMap((v) => v.split(",")).filter(Boolean);
  const num = (k: string) => (sp.get(k) ? Number(sp.get(k)) : undefined);
  return {
    q: sp.get("q") ?? undefined,
    kind: (sp.get("kind") as ListingQuery["kind"]) ?? undefined,
    status: arr("status") as ListingQuery["status"],
    property_type: arr("property_type") as ListingQuery["property_type"],
    min_price: num("min_price"),
    max_price: num("max_price"),
    min_beds: num("min_beds"),
    min_baths: num("min_baths"),
    min_sqft: num("min_sqft"),
    city: sp.get("city") ?? undefined,
    neighborhood: sp.get("neighborhood") ?? undefined,
    features: arr("features"),
    bbox: sp.get("bbox") ?? undefined,
    sort: (sp.get("sort") as ListingSort) ?? undefined,
  };
}

function filterListings(q: ListingQuery, user: User | null) {
  const statuses = Array.isArray(q.status) && q.status.length ? q.status : q.status && !Array.isArray(q.status) ? [q.status] : ["ACTIVE", "COMING_SOON"];
  let rows = db().listings.filter((l) => statuses.includes(l.status));
  if (q.q) {
    const term = q.q.toLowerCase();
    rows = rows.filter((l) => [l.title, l.headline, l.address.city, l.address.neighborhood, l.address.line1, l.property_type, ...l.features].join(" ").toLowerCase().includes(term));
  }
  if (q.kind) rows = rows.filter((l) => l.kind === q.kind);
  if (q.property_type?.length) rows = rows.filter((l) => q.property_type!.includes(l.property_type));
  if (q.min_price) rows = rows.filter((l) => (l.price_cents ?? 0) >= q.min_price!);
  if (q.max_price) rows = rows.filter((l) => (l.price_cents ?? 0) <= q.max_price!);
  if (q.min_beds) rows = rows.filter((l) => l.beds >= q.min_beds!);
  if (q.min_baths) rows = rows.filter((l) => l.baths >= q.min_baths!);
  if (q.min_sqft) rows = rows.filter((l) => (l.interior_sqft ?? 0) >= q.min_sqft!);
  if (q.city) rows = rows.filter((l) => l.address.city.toLowerCase() === q.city!.toLowerCase());
  if (q.neighborhood) rows = rows.filter((l) => l.address.neighborhood.toLowerCase() === q.neighborhood!.toLowerCase());
  if (q.features?.length) rows = rows.filter((l) => q.features!.every((f) => l.features.includes(f)));
  if (q.bbox) {
    const [minLng, minLat, maxLng, maxLat] = q.bbox.split(",").map(Number) as [number, number, number, number];
    rows = rows.filter((l) => !!l.location && l.location.lng >= minLng && l.location.lng <= maxLng && l.location.lat >= minLat && l.location.lat <= maxLat);
  }
  const sorters: Record<ListingSort, (a: Listing, b: Listing) => number> = {
    newest: (a, b) => (b.listed_at ?? b.created_at).localeCompare(a.listed_at ?? a.created_at),
    price_asc: (a, b) => (a.price_cents ?? 0) - (b.price_cents ?? 0),
    price_desc: (a, b) => (b.price_cents ?? 0) - (a.price_cents ?? 0),
    price_per_sqft: (a, b) => (b.price_per_sqft_cents ?? 0) - (a.price_per_sqft_cents ?? 0),
    sqft_desc: (a, b) => (b.interior_sqft ?? 0) - (a.interior_sqft ?? 0),
  };
  rows = [...rows].sort(sorters[q.sort ?? "newest"] ?? sorters.newest);
  return rows.map((l) => present(l, user));
}

const findListing = (idOrSlug: string) => db().listings.find((l) => l.id === idOrSlug || l.slug === idOrSlug);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};
const haversine = (a: { lat: number; lng: number } | null, b: { lat: number; lng: number } | null) => {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

const scopeAgent = (user: User) => (agentId: string) => user.role === "BROKER_ADMIN" || agentId === user.id;

// ------------------------------------------------------------------ handlers
export const handlers: HttpHandler[] = [
  http.get(`${BASE}/health`, () => HttpResponse.json({ status: "ok", db: "ok", queue: "ok" })),

  // ---------------------------------------------------------------- auth
  http.post(`${BASE}/auth/login`, async ({ request }) => {
    const { email, password } = await body<{ email: string; password: string }>(request);
    const user = db().users.find((u) => u.email.toLowerCase() === String(email ?? "").toLowerCase());
    if (!user || password !== DEMO_PASSWORD) return err(401, "unauthorized", "Invalid email or password");
    return HttpResponse.json({ ...issue(user), user });
  }),
  http.post(`${BASE}/auth/register`, async ({ request }) => {
    const b = await body<{ name: string; email: string; password: string }>(request);
    if (!b.email || !b.password || b.password.length < 8 || !b.name) return err(422, "validation_error", "Name, email and an 8+ character password are required");
    if (db().users.some((u) => u.email === b.email)) return err(409, "conflict", "An account with this email already exists");
    const user: User = { id: uid(2), email: b.email, name: b.name, role: "CLIENT", avatar_url: null, phone: null, organization: null, agent_profile: null, created_at: new Date().toISOString() };
    db().users.push(user);
    db().favorites[user.id] = new Set();
    return HttpResponse.json({ ...issue(user), user }, { status: 201 });
  }),
  http.post(`${BASE}/auth/refresh`, async ({ request }) => {
    const { refresh_token } = await body<{ refresh_token: string }>(request);
    const claims = refresh_token ? decode(refresh_token) : null;
    if (!claims || claims.typ !== "refresh" || !db().refreshTokens.has(refresh_token) || claims.exp * 1000 < Date.now()) return err(401, "unauthorized", "Invalid refresh token");
    db().refreshTokens.delete(refresh_token); // rotation
    const user = db().users.find((u) => u.id === claims.sub);
    if (!user) return err(401, "unauthorized", "Invalid refresh token");
    return HttpResponse.json(issue(user));
  }),
  http.post(`${BASE}/auth/logout`, async ({ request }) => {
    const { refresh_token } = await body<{ refresh_token: string }>(request);
    if (refresh_token) db().refreshTokens.delete(refresh_token);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${BASE}/me`, ({ request }) => {
    const g = requireUser(request);
    return "res" in g ? g.res : HttpResponse.json(g.user);
  }),
  http.patch(`${BASE}/me`, async ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    Object.assign(g.user, await body<Partial<User>>(request));
    return HttpResponse.json(g.user);
  }),

  // ---------------------------------------------------------------- public catalog
  http.get(`${BASE}/listings`, async ({ request }) => {
    const url = new URL(request.url);
    const rows = filterListings(parseListingQuery(url), currentUser(request));
    await delay(120);
    return HttpResponse.json(paginate(rows, url, 24));
  }),
  http.get(`${BASE}/listings/map`, ({ request }) => {
    const url = new URL(request.url);
    // Same as the API: redacted private-exclusive teasers carry no coordinates, so they never become pins.
    const user = currentUser(request);
    const rows = filterListings(parseListingQuery(url), user)
      .filter((l) => l.visibility !== "PRIVATE_EXCLUSIVE" || hasPrivateAccess(user, l))
      .slice(0, 500);
    return HttpResponse.json({
      data: rows.map((l) => ({ id: l.id, slug: l.slug, price_cents: l.price_cents, location: l.location, cover_url: l.media[0]?.url ?? null, beds: l.beds, baths: l.baths })),
    });
  }),
  http.get(`${BASE}/listings/:id/comparables`, ({ params }) => {
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    const sold = db()
      .listings.filter((s) => s.status === "SOLD" && s.id !== l.id)
      .map((s) => ({ s, d: haversine(l.location, s.location) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 6);
    const data = sold.map(({ s, d }) => ({
      listing: listingSummary(s),
      distance_km: +d.toFixed(1),
      sold_price_cents: s.sold_price_cents ?? 0,
      price_per_sqft_cents: Math.round((s.sold_price_cents ?? 0) / (s.interior_sqft ?? 1)),
      sold_at: s.sold_at ?? NOW.toISOString(),
    }));
    return HttpResponse.json({ data, median_price_per_sqft_cents: median(data.map((c) => c.price_per_sqft_cents)) });
  }),
  http.get(`${BASE}/listings/:idOrSlug`, ({ request, params }) => {
    const l = findListing(String(params.idOrSlug));
    const user = currentUser(request);
    if (!l || (l.status === "DRAFT" && !(user && user.role !== "CLIENT"))) return notFound("Listing");
    if (l.stats) l.stats.views += 1;
    return HttpResponse.json(present(l, user));
  }),
  http.get(`${BASE}/neighborhoods`, () => {
    const groups = new Map<string, Listing[]>();
    for (const l of db().listings) {
      if (l.kind !== "SALE" || l.status === "DRAFT") continue;
      const arr = groups.get(l.address.neighborhood) ?? [];
      arr.push(l);
      groups.set(l.address.neighborhood, arr);
    }
    return HttpResponse.json(
      [...groups.entries()].map(([name, ls]) => {
        const active = ls.filter((l) => l.status === "ACTIVE" || l.status === "COMING_SOON");
        const priced = ls.map((l) => l.sold_price_cents ?? l.price_cents ?? 0);
        return {
          name,
          city: ls[0]!.address.city,
          listings_count: active.length,
          median_price_cents: median(priced),
          median_price_per_sqft_cents: median(ls.map((l) => Math.round((l.sold_price_cents ?? l.price_cents ?? 0) / (l.interior_sqft ?? 1)))),
          avg_days_on_market: Math.round(active.reduce((s, l) => s + l.days_on_market, 0) / Math.max(1, active.length)),
          cover_url: NEIGHBORHOOD_COVERS[name] ?? null,
        };
      }),
    );
  }),
  http.get(`${BASE}/agents`, () => HttpResponse.json(db().agentProfiles)),
  http.get(`${BASE}/agents/:slug`, ({ request, params }) => {
    const p = db().agentProfiles.find((a) => a.slug === params.slug);
    if (!p) return notFound("Agent");
    const user = currentUser(request);
    const listings = db()
      .listings.filter((l) => l.agent.id === p.user_id && (l.status === "ACTIVE" || l.status === "COMING_SOON" || l.status === "SOLD"))
      .map((l) => present(l, user));
    return HttpResponse.json({ ...p, listings });
  }),
  http.post(`${BASE}/listings/:id/inquiries`, async ({ request, params }) => {
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    const b = await body<{ name: string; email: string; phone?: string; message: string }>(request);
    if (!b.name || !b.email || !b.message) return err(422, "validation_error", "Name, email and message are required");
    const existing = db().leads.find((x) => x.email === b.email && x.agent_id === l.agent.id);
    const now = new Date().toISOString();
    if (existing) {
      existing.notes.unshift({ id: uid(9), body: `Inquiry on ${l.title}: ${b.message}`, created_at: now });
      existing.last_activity_at = now;
      if (!existing.interested_listing_ids.includes(l.id)) existing.interested_listing_ids.push(l.id);
    } else {
      db().leads.unshift({
        id: uid(9),
        agent_id: l.agent.id,
        client: null,
        name: b.name,
        email: b.email,
        phone: b.phone ?? null,
        source: "INQUIRY",
        stage: "NEW",
        budget_min_cents: null,
        budget_max_cents: null,
        interested_listing_ids: [l.id],
        score: 60,
        notes: [{ id: uid(9), body: `Inquiry on ${l.title}: ${b.message}`, created_at: now }],
        next_task: { title: "Respond to inquiry", due_at: new Date(Date.now() + 4 * 3600_000).toISOString() },
        last_activity_at: now,
        created_at: now,
      });
    }
    return HttpResponse.json({ ok: true }, { status: 201 });
  }),

  // ---------------------------------------------------------------- client: favorites & saved searches
  http.get(`${BASE}/me/favorites`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const ids = db().favorites[g.user.id] ?? new Set();
    return HttpResponse.json({ data: db().listings.filter((l) => ids.has(l.id)).map((l) => present(l, g.user)), next_cursor: null });
  }),
  http.put(`${BASE}/me/favorites/:listingId`, ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const l = findListing(String(params.listingId));
    if (!l) return notFound("Listing");
    (db().favorites[g.user.id] ??= new Set()).add(l.id);
    if (l.stats) l.stats.saves += 1;
    return new HttpResponse(null, { status: 204 });
  }),
  http.delete(`${BASE}/me/favorites/:listingId`, ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    db().favorites[g.user.id]?.delete(String(params.listingId));
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${BASE}/me/saved-searches`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().savedSearches.filter((s) => s.user_id === g.user.id), next_cursor: null });
  }),
  http.post(`${BASE}/me/saved-searches`, async ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const b = await body<{ name: string; filters: SavedSearchFilters; alert_frequency: "INSTANT" | "DAILY" | "OFF" }>(request);
    if (!b.name) return err(422, "validation_error", "Name is required");
    const s = { id: uid(4), user_id: g.user.id, name: b.name, filters: b.filters ?? {}, alert_frequency: b.alert_frequency ?? "DAILY", last_alerted_at: null, new_matches: 0, created_at: new Date().toISOString() };
    db().savedSearches.unshift(s);
    return HttpResponse.json(s, { status: 201 });
  }),
  http.delete(`${BASE}/me/saved-searches/:id`, ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    db().savedSearches = db().savedSearches.filter((s) => !(s.id === params.id && s.user_id === g.user.id));
    return new HttpResponse(null, { status: 204 });
  }),

  // ---------------------------------------------------------------- showings
  http.post(`${BASE}/listings/:id/showings`, async ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    const b = await body<{ requested_slots: ShowingRequest["requested_slots"]; kind: ShowingRequest["kind"]; notes?: string }>(request);
    if (!Array.isArray(b.requested_slots) || b.requested_slots.length < 1 || b.requested_slots.length > 3)
      return err(422, "validation_error", "Provide between 1 and 3 requested slots", { requested_slots: "1..3 required" });
    const agent = db().users.find((u) => u.id === l.agent.id)!;
    const s: ShowingRequest = {
      id: uid(5),
      listing: listingSummary(l),
      client: summary(g.user),
      agent: summary(agent),
      status: "REQUESTED",
      requested_slots: b.requested_slots,
      confirmed_slot: null,
      kind: b.kind ?? "IN_PERSON",
      notes: b.notes ?? null,
      feedback: null,
      decline_reason: null,
      created_at: new Date().toISOString(),
    };
    db().showings.unshift(s);
    notify(agent.id, "Showing requested", `${g.user.name} requested a showing at ${l.title}.`, "/agent/showings", "showing.requested");
    return HttpResponse.json(s, { status: 201 });
  }),
  http.get(`${BASE}/me/showings`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().showings.filter((s) => s.client.id === g.user.id), next_cursor: null });
  }),
  http.get(`${BASE}/agent/showings`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const status = new URL(request.url).searchParams.get("status");
    const rows = db().showings.filter((s) => scopeAgent(g.user)(s.agent.id) && (!status || s.status === status));
    return HttpResponse.json({ data: rows, next_cursor: null });
  }),
  http.post(`${BASE}/showings/:id/:action`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const s = db().showings.find((x) => x.id === params.id);
    if (!s) return notFound("Showing");
    const b = await body<{ slot?: ShowingRequest["confirmed_slot"]; slots?: ShowingRequest["requested_slots"]; reason?: string; feedback?: ShowingRequest["feedback"] }>(request);
    switch (params.action) {
      case "confirm":
        if (!["REQUESTED", "RESCHEDULED"].includes(s.status)) return err(409, "invalid_state", `Cannot confirm a ${s.status} showing`);
        s.status = "CONFIRMED";
        s.confirmed_slot = b.slot ?? s.requested_slots[0] ?? null;
        notify(s.client.id, "Showing confirmed", `${s.listing.title} is confirmed.`, "/account/showings", "showing.confirmed");
        break;
      case "reschedule":
        if (!b.slots?.length) return err(422, "validation_error", "Provide at least one slot");
        s.status = "RESCHEDULED";
        s.requested_slots = b.slots;
        s.confirmed_slot = null;
        notify(s.client.id, "New times proposed", `${s.agent.name} proposed new times for ${s.listing.title}.`, "/account/showings", "showing.rescheduled");
        break;
      case "decline":
        s.status = "DECLINED";
        s.notes = b.reason ? `Declined: ${b.reason}` : s.notes;
        break;
      case "complete":
        if (s.status !== "CONFIRMED") return err(409, "invalid_state", "Only confirmed showings can be completed");
        s.status = "COMPLETED";
        s.feedback = b.feedback ?? null;
        break;
      default:
        return notFound("Action");
    }
    return HttpResponse.json(s);
  }),

  // ---------------------------------------------------------------- private access
  http.post(`${BASE}/listings/:id/private-access`, async ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l || l.visibility !== "PRIVATE_EXCLUSIVE") return notFound("Private listing");
    const existing = db().privateAccess.find((p) => p.listing_id === l.id && p.client_id === g.user.id);
    if (existing) return HttpResponse.json(existing);
    const { message } = await body<{ message: string }>(request);
    const r = { id: uid(6), listing_id: l.id, client_id: g.user.id, status: "PENDING" as const, nda_signed: false, agent_approved: false, listing: listingSummary(l), client: summary(g.user), message: message ?? null, created_at: new Date().toISOString() };
    db().privateAccess.unshift(r);
    notify(l.agent.id, "Private access request", `${g.user.name} requested access to ${l.title}.`, "/agent/private-access", "private_access.requested");
    return HttpResponse.json({ id: r.id, status: r.status, nda_signed: r.nda_signed }, { status: 201 });
  }),
  http.post(`${BASE}/private-access/:id/sign-nda`, async ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const r = db().privateAccess.find((p) => p.id === params.id && p.client_id === g.user.id);
    if (!r) return notFound("Access request");
    const { full_name } = await body<{ full_name: string }>(request);
    if (!full_name || full_name.trim().length < 3) return err(422, "validation_error", "Type your full legal name to sign");
    r.nda_signed = true;
    return HttpResponse.json({ id: r.id, status: r.status, nda_signed: true });
  }),
  http.get(`${BASE}/agent/private-access`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const status = new URL(request.url).searchParams.get("status");
    const rows = db().privateAccess.filter((p) => {
      const l = findListing(p.listing_id);
      return l && scopeAgent(g.user)(l.agent.id) && (!status || p.status === status);
    });
    return HttpResponse.json({ data: rows, next_cursor: null });
  }),
  http.post(`${BASE}/private-access/:id/:decision`, ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const r = db().privateAccess.find((p) => p.id === params.id);
    if (!r) return notFound("Access request");
    if (params.decision === "approve") {
      if (!r.nda_signed) return err(409, "invalid_state", "The client must sign the NDA before approval");
      r.status = "APPROVED";
      notify(r.client_id, "Private access approved", `You can now view ${r.listing?.title}.`, `/listings/${r.listing?.slug}`, "private_access.approved");
    } else if (params.decision === "deny") r.status = "DENIED";
    else return notFound("Action");
    return HttpResponse.json(r);
  }),

  // ---------------------------------------------------------------- offers
  http.post(`${BASE}/listings/:id/offers`, async ({ request, params }) => {
    const g = requireUser(request, ["CLIENT"]);
    if ("res" in g) return g.res;
    const user = g.user;
    return idempotent(request, user, async () => {
      const l = findListing(String(params.id));
      if (!l) return notFound("Listing");
      if (!["ACTIVE", "COMING_SOON"].includes(l.status)) return err(409, "invalid_state", "This listing is not accepting offers");
      const b = await body<OfferTerms & { message?: string }>(request);
      if (!b.amount_cents || b.amount_cents <= 0 || !b.closing_date) return err(422, "validation_error", "Offer amount and closing date are required");
      const { message, ...terms } = b;
      const agent = db().users.find((u) => u.id === l.agent.id)!;
      const o: Offer = {
        id: uid(7),
        listing: listingSummary(l),
        buyer: summary(user),
        agent: summary(agent),
        status: "SUBMITTED",
        current: terms,
        history: [{ version: 1, by: "BUYER", terms, message: message ?? null, created_at: new Date().toISOString() }],
        expires_at: new Date(Date.now() + 3 * 86400_000).toISOString(),
        created_at: new Date().toISOString(),
        awaiting: "AGENT",
        deal_id: null,
      };
      db().offers.unshift(o);
      notify(agent.id, "New offer received", `${user.name} offered on ${l.title}.`, "/agent/offers", "offer.submitted");
      return HttpResponse.json(o, { status: 201 });
    });
  }),
  http.get(`${BASE}/me/offers`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().offers.filter((o) => o.buyer.id === g.user.id), next_cursor: null });
  }),
  http.get(`${BASE}/agent/offers`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const status = new URL(request.url).searchParams.get("status");
    return HttpResponse.json({ data: db().offers.filter((o) => scopeAgent(g.user)(o.agent.id) && (!status || o.status === status)), next_cursor: null });
  }),
  http.post(`${BASE}/offers/:id/:action`, async ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const o = db().offers.find((x) => x.id === params.id);
    if (!o) return notFound("Offer");
    const isBuyer = o.buyer.id === g.user.id;
    const isAgent = g.user.role !== "CLIENT" && scopeAgent(g.user)(o.agent.id);
    if (!isBuyer && !isAgent) return forbidden();
    const open = ["SUBMITTED", "COUNTERED"].includes(o.status);
    const lastBy = o.history.at(-1)?.by;
    const now = new Date().toISOString();
    switch (params.action) {
      case "counter": {
        if (!open) return err(409, "invalid_state", `Offer is ${o.status}`);
        const b = await body<{ terms: OfferTerms; message?: string }>(request);
        if (!b.terms?.amount_cents) return err(422, "validation_error", "Counter terms are required");
        const by = isBuyer ? "BUYER" : "AGENT";
        if (lastBy === by) return err(409, "invalid_state", "Waiting for the other party to respond");
        o.current = b.terms;
        o.status = "COUNTERED";
        o.history.push({ version: o.history.length + 1, by, terms: b.terms, message: b.message ?? null, created_at: now });
        o.expires_at = new Date(Date.now() + 2 * 86400_000).toISOString();
        notify(isBuyer ? o.agent.id : o.buyer.id, "Counter-offer received", `New terms on ${o.listing.title}.`, isBuyer ? "/agent/offers" : "/account/offers", "offer.countered");
        return HttpResponse.json(o);
      }
      case "accept": {
        if (!open) return err(409, "invalid_state", `Offer is ${o.status}`);
        const by = isBuyer ? "BUYER" : "AGENT";
        if (lastBy === by) return err(409, "invalid_state", "You cannot accept your own terms");
        o.status = "ACCEPTED";
        const l = findListing(o.listing.id);
        if (l) l.status = "UNDER_CONTRACT";
        const price = o.current.amount_cents;
        const total = Math.round(price * 0.025);
        const deal: Deal = {
          id: uid(8),
          listing: o.listing,
          offer_id: o.id,
          buyer: o.buyer,
          agent: o.agent,
          status: "OPEN",
          price_cents: price,
          earnest_money: { amount_cents: o.current.earnest_money_cents, status: "PENDING", payment_intent_client_secret: null },
          milestones: (["EARNEST_MONEY", "INSPECTION", "APPRAISAL", "FINANCING", "TITLE", "FINAL_WALKTHROUGH", "CLOSING"] as const).map((key, i) => ({
            key,
            status: key === "FINANCING" && o.current.financing === "CASH" ? "WAIVED" : "PENDING",
            due_at: new Date(Date.now() + (i * 5 + 2) * 86400_000).toISOString(),
            completed_at: null,
          })),
          documents: [{ id: uid(8), name: "Residential Purchase Agreement", kind: "PURCHASE_AGREEMENT", url: "#", signed: false, signed_at: null }],
          commission: {
            total_cents: total,
            rate_bps: 250,
            splits: [
              { party: "AGENT", party_id: o.agent.id, amount_cents: Math.round(total * 0.7) },
              { party: "BROKERAGE", party_id: "brokerage", amount_cents: Math.round(total * 0.3) },
            ],
          },
          closed_at: null,
          created_at: now,
        };
        db().deals.unshift(deal);
        o.deal_id = deal.id;
        notify(isBuyer ? o.agent.id : o.buyer.id, "Offer accepted", `${o.listing.title} is now under contract.`, isBuyer ? "/agent/deals" : `/account/deals/${deal.id}`, "offer.accepted");
        return HttpResponse.json(o);
      }
      case "withdraw":
        if (!isBuyer) return forbidden();
        if (!open) return err(409, "invalid_state", `Offer is ${o.status}`);
        o.status = "WITHDRAWN";
        return HttpResponse.json(o);
      case "reject":
        if (!isAgent) return forbidden();
        if (!open) return err(409, "invalid_state", `Offer is ${o.status}`);
        o.status = "REJECTED";
        notify(o.buyer.id, "Offer declined", `The sellers declined your offer on ${o.listing.title}.`, "/account/offers", "offer.rejected");
        return HttpResponse.json(o);
      default:
        return notFound("Action");
    }
  }),

  // ---------------------------------------------------------------- deals
  http.get(`${BASE}/me/deals`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().deals.filter((d) => d.buyer.id === g.user.id), next_cursor: null });
  }),
  http.get(`${BASE}/agent/deals`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().deals.filter((d) => scopeAgent(g.user)(d.agent.id)), next_cursor: null });
  }),
  http.get(`${BASE}/deals/:id`, ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const d = db().deals.find((x) => x.id === params.id);
    if (!d) return notFound("Deal");
    if (d.buyer.id !== g.user.id && !(g.user.role !== "CLIENT" && scopeAgent(g.user)(d.agent.id))) return forbidden();
    return HttpResponse.json(d);
  }),
  http.post(`${BASE}/deals/:id/earnest-money`, ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return idempotent(request, g.user, () => {
      const d = db().deals.find((x) => x.id === params.id && x.buyer.id === g.user.id);
      if (!d) return notFound("Deal");
      if (!["PENDING", "FAILED"].includes(d.earnest_money.status)) return err(409, "invalid_state", `Earnest money is ${d.earnest_money.status}`);
      d.earnest_money.status = "PROCESSING";
      d.earnest_money.payment_intent_client_secret = `pi_mock_${d.id.slice(-6)}_secret_${Math.random().toString(36).slice(2, 10)}`;
      // mock mode: the fake webhook settles the payment a few seconds later
      setTimeout(() => {
        d.earnest_money.status = "HELD";
        const m = d.milestones.find((x) => x.key === "EARNEST_MONEY");
        if (m) {
          m.status = "DONE";
          m.completed_at = new Date().toISOString();
        }
        if (d.status === "OPEN") d.status = "IN_ESCROW";
        notify(d.buyer.id, "Earnest money received", `${d.listing.title}: funds are held in escrow.`, `/account/deals/${d.id}`, "deal.earnest_held");
      }, 3000);
      return HttpResponse.json({ payment_intent_client_secret: d.earnest_money.payment_intent_client_secret, status: d.earnest_money.status });
    });
  }),
  http.post(`${BASE}/deals/:id/documents/:docId/sign`, async ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const d = db().deals.find((x) => x.id === params.id);
    const doc = d?.documents.find((x) => x.id === params.docId);
    if (!d || !doc) return notFound("Document");
    const { full_name } = await body<{ full_name: string }>(request);
    if (!full_name || full_name.trim().length < 3) return err(422, "validation_error", "Type your full legal name to sign");
    doc.signed = true;
    doc.signed_at = new Date().toISOString();
    return HttpResponse.json(d);
  }),
  http.post(`${BASE}/deals/:id/milestones/:key`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const d = db().deals.find((x) => x.id === params.id);
    const m = d?.milestones.find((x) => x.key === params.key);
    if (!d || !m) return notFound("Milestone");
    const { status } = await body<{ status: "PENDING" | "DONE" | "WAIVED" }>(request);
    m.status = status;
    m.completed_at = status === "DONE" ? new Date().toISOString() : null;
    const pending = d.milestones.filter((x) => x.key !== "CLOSING" && x.status === "PENDING").length;
    if (d.status !== "CLOSED") d.status = pending === 0 ? "CLEAR_TO_CLOSE" : d.earnest_money.status === "HELD" ? "IN_ESCROW" : d.status;
    return HttpResponse.json(d);
  }),
  http.post(`${BASE}/deals/:id/documents`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const d = db().deals.find((x) => x.id === params.id);
    if (!d) return notFound("Deal");
    const b = await body<{ name: string; kind: string; url: string }>(request);
    d.documents.push({ id: uid(8), name: b.name, kind: b.kind, url: b.url || "#", signed: false, signed_at: null });
    return HttpResponse.json(d, { status: 201 });
  }),
  http.post(`${BASE}/deals/:id/close`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const d = db().deals.find((x) => x.id === params.id);
    if (!d) return notFound("Deal");
    if (d.status === "CLOSED") return err(409, "invalid_state", "Deal already closed");
    const { final_price_cents } = await body<{ final_price_cents?: number }>(request);
    if (final_price_cents) d.price_cents = final_price_cents;
    d.status = "CLOSED";
    d.closed_at = new Date().toISOString();
    d.milestones.forEach((m) => {
      if (m.status === "PENDING") {
        m.status = "DONE";
        m.completed_at = d.closed_at;
      }
    });
    const l = findListing(d.listing.id);
    if (l) {
      l.status = "SOLD";
      l.sold_at = d.closed_at;
      l.sold_price_cents = d.price_cents;
    }
    return HttpResponse.json(d);
  }),

  // ---------------------------------------------------------------- tenant
  http.get(`${BASE}/me/leases`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().leases.filter((l) => l.tenant.id === g.user.id), next_cursor: null });
  }),
  http.patch(`${BASE}/me/leases/:id`, async ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const lease = db().leases.find((l) => l.id === params.id && l.tenant.id === g.user.id);
    if (!lease) return notFound("Lease");
    const { autopay } = await body<{ autopay: boolean }>(request);
    lease.autopay = Boolean(autopay);
    return HttpResponse.json(lease);
  }),
  http.get(`${BASE}/me/rent-invoices`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const leaseIds = new Set(db().leases.filter((l) => l.tenant.id === g.user.id).map((l) => l.id));
    const rows = db().invoices.filter((i) => leaseIds.has(i.lease_id)).sort((a, b) => b.period.localeCompare(a.period));
    return HttpResponse.json({ data: rows, next_cursor: null });
  }),
  http.post(`${BASE}/rent-invoices/:id/pay`, ({ request, params }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return idempotent(request, g.user, () => {
      const inv = db().invoices.find((i) => i.id === params.id);
      if (!inv) return notFound("Invoice");
      if (!["OPEN", "OVERDUE"].includes(inv.status)) return err(409, "invalid_state", `Invoice is ${inv.status}`);
      inv.status = "PROCESSING";
      inv.payment_intent_client_secret = `pi_mock_rent_${inv.id.slice(-6)}_secret_x`;
      setTimeout(() => {
        inv.status = "PAID";
        inv.paid_at = new Date().toISOString();
      }, 3000);
      return HttpResponse.json({ payment_intent_client_secret: inv.payment_intent_client_secret, status: inv.status });
    });
  }),
  http.get(`${BASE}/me/maintenance-requests`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().maintenance.filter((m) => m.tenant?.id === g.user.id), next_cursor: null });
  }),
  http.post(`${BASE}/me/maintenance-requests`, async ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const b = await body<{ lease_id: string; title: string; description: string; category: MaintenanceRequest["category"]; priority: MaintenanceRequest["priority"]; photos?: string[] }>(request);
    const lease = db().leases.find((l) => l.id === b.lease_id && l.tenant.id === g.user.id);
    if (!lease) return err(422, "validation_error", "Unknown lease");
    if (!b.title || !b.description) return err(422, "validation_error", "Title and description are required");
    const m: MaintenanceRequest = {
      id: uid(13),
      unit: { id: lease.unit.id, label: lease.unit.label },
      property: { id: lease.property.id, name: lease.property.name, city: lease.property.city },
      tenant: summary(g.user),
      title: b.title,
      description: b.description,
      category: b.category ?? "GENERAL",
      priority: b.priority ?? "NORMAL",
      status: "OPEN",
      vendor: null,
      photos: b.photos ?? [],
      cost_cents: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    db().maintenance.unshift(m);
    return HttpResponse.json(m, { status: 201 });
  }),

  // ---------------------------------------------------------------- notifications
  http.get(`${BASE}/me/notifications`, ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().notifications[g.user.id] ?? [], next_cursor: null });
  }),
  http.post(`${BASE}/me/notifications/read`, async ({ request }) => {
    const g = requireUser(request);
    if ("res" in g) return g.res;
    const { ids } = await body<{ ids: string[] | "all" }>(request);
    const now = new Date().toISOString();
    for (const n of db().notifications[g.user.id] ?? []) if (ids === "all" || ids?.includes(n.id)) n.read_at ??= now;
    return new HttpResponse(null, { status: 204 });
  }),

  // ---------------------------------------------------------------- agent workspace
  http.get(`${BASE}/agent/dashboard`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const mine = scopeAgent(g.user);
    const listings = db().listings.filter((l) => mine(l.agent.id));
    const leads = db().leads.filter((l) => mine(l.agent_id));
    const openLeads = leads.filter((l) => !["CLOSED_WON", "CLOSED_LOST"].includes(l.stage));
    const deals = db().deals.filter((d) => mine(d.agent.id));
    const profile = db().agentProfiles.find((p) => p.user_id === g.user.id);
    return HttpResponse.json({
      kpis: {
        active_listings: listings.filter((l) => l.status === "ACTIVE").length,
        pending_showings: db().showings.filter((s) => mine(s.agent.id) && ["REQUESTED", "RESCHEDULED"].includes(s.status)).length,
        open_offers: db().offers.filter((o) => mine(o.agent.id) && ["SUBMITTED", "COUNTERED"].includes(o.status)).length,
        pipeline_value_cents: openLeads.reduce((s, l) => s + (l.budget_max_cents ?? 0), 0),
        ytd_volume_cents: profile ? Math.round(profile.sales_volume_cents * 0.28) : 728_600_000_00,
        ytd_commission_cents: profile ? Math.round(profile.sales_volume_cents * 0.28 * 0.025 * 0.7) : 12_750_000_00,
      },
      upcoming_showings: db()
        .showings.filter((s) => mine(s.agent.id) && ["CONFIRMED", "REQUESTED", "RESCHEDULED"].includes(s.status))
        .map((s) => {
          const slot = s.confirmed_slot ?? s.requested_slots[0]!;
          return { id: s.id, listing: { id: s.listing.id, title: s.listing.title, slug: s.listing.slug }, client: s.client, status: s.status, kind: s.kind, starts_at: slot.starts_at, ends_at: slot.ends_at };
        })
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .slice(0, 5),
      hot_leads: [...openLeads]
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((l) => ({ id: l.id, name: l.name, email: l.email, stage: l.stage, score: l.score, source: l.source, last_activity_at: l.last_activity_at, budget_min_cents: l.budget_min_cents, budget_max_cents: l.budget_max_cents })),
      recent_activity: db().activity,
      _deals: deals.length,
    });
  }),
  http.get(`${BASE}/agent/listings`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const status = new URL(request.url).searchParams.get("status");
    const rows = db().listings.filter((l) => scopeAgent(g.user)(l.agent.id) && (!status || l.status === status));
    return HttpResponse.json({ data: rows, next_cursor: null, total: rows.length });
  }),
  http.post(`${BASE}/agent/listings`, async ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const b = await body<Partial<Listing>>(request);
    if (!b.title || !b.price_cents) return err(422, "validation_error", "Title and price are required");
    const now = new Date().toISOString();
    const profile = db().agentProfiles.find((p) => p.user_id === g.user.id);
    const l: Listing = {
      id: uid(3),
      slug: `${b.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.random().toString(36).slice(2, 6)}`,
      status: "DRAFT",
      kind: b.kind ?? "SALE",
      visibility: b.visibility ?? "PUBLIC",
      title: b.title,
      headline: b.headline ?? "",
      description: b.description ?? "",
      price_cents: b.price_cents,
      currency: "USD",
      price_per_sqft_cents: b.interior_sqft ? Math.round(b.price_cents / b.interior_sqft) : null,
      property_type: b.property_type ?? "SINGLE_FAMILY",
      beds: b.beds ?? 0,
      baths: b.baths ?? 0,
      half_baths: b.half_baths ?? 0,
      interior_sqft: b.interior_sqft ?? 0,
      lot_sqft: b.lot_sqft ?? null,
      year_built: b.year_built ?? null,
      parking: b.parking ?? 0,
      address: b.address ?? { line1: "", city: "", state: "", zip: "", country: "US", neighborhood: "" },
      location: b.location ?? { lat: 34.07, lng: -118.4 },
      features: b.features ?? [],
      amenities: b.amenities ?? [],
      views: b.views ?? [],
      media: [],
      hoa_cents_monthly: b.hoa_cents_monthly ?? null,
      tax_cents_yearly: b.tax_cents_yearly ?? null,
      days_on_market: 0,
      agent: { id: g.user.id, name: g.user.name, slug: profile?.slug ?? "", photo_url: profile?.photo_url ?? null, phone: g.user.phone, email: g.user.email },
      organization: { id: g.user.organization?.id ?? "", name: g.user.organization?.name ?? "", logo_url: null },
      open_houses: [],
      stats: { views: 0, saves: 0, showings: 0 },
      is_favorite: false,
      teaser: false,
      private_access: null,
      mls_id: null,
      created_at: now,
      updated_at: now,
      listed_at: null,
      sold_at: null,
      sold_price_cents: null,
    };
    db().listings.unshift(l);
    return HttpResponse.json(l, { status: 201 });
  }),
  http.patch(`${BASE}/agent/listings/:id`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l || !scopeAgent(g.user)(l.agent.id)) return notFound("Listing");
    Object.assign(l, await body<Partial<Listing>>(request), { updated_at: new Date().toISOString() });
    if (l.price_cents && l.interior_sqft) l.price_per_sqft_cents = Math.round(l.price_cents / l.interior_sqft);
    return HttpResponse.json(l);
  }),
  http.post(`${BASE}/agent/listings/:id/status`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l || !scopeAgent(g.user)(l.agent.id)) return notFound("Listing");
    const { status } = await body<{ status: Listing["status"] }>(request);
    const allowed: Record<Listing["status"], Listing["status"][]> = {
      DRAFT: ["COMING_SOON", "ACTIVE"],
      COMING_SOON: ["ACTIVE", "OFF_MARKET", "DRAFT"],
      ACTIVE: ["UNDER_CONTRACT", "OFF_MARKET"],
      UNDER_CONTRACT: ["ACTIVE", "SOLD"],
      SOLD: [],
      OFF_MARKET: ["ACTIVE", "DRAFT"],
    };
    if (!allowed[l.status].includes(status)) return err(409, "invalid_state", `Cannot move a listing from ${l.status} to ${status}`, { allowed: allowed[l.status] });
    if (status === "ACTIVE" && !l.media.length) return err(422, "validation_error", "Add at least one photo before publishing");
    l.status = status;
    if (status === "ACTIVE" && !l.listed_at) l.listed_at = new Date().toISOString();
    l.updated_at = new Date().toISOString();
    return HttpResponse.json(l);
  }),
  http.post(`${BASE}/agent/listings/:id/media`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    const b = await body<{ kind: Listing["media"][number]["kind"]; url: string; caption?: string }>(request);
    if (!b.url) return err(422, "validation_error", "URL is required");
    const m = { id: uid(3), kind: b.kind ?? "PHOTO", url: b.url, caption: b.caption ?? null, position: l.media.length };
    l.media.push(m);
    return HttpResponse.json(m, { status: 201 });
  }),
  http.delete(`${BASE}/agent/listings/:id/media/:mediaId`, ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    l.media = l.media.filter((m) => m.id !== params.mediaId).map((m, i) => ({ ...m, position: i }));
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${BASE}/agent/listings/:id/open-houses`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    const b = await body<{ starts_at: string; ends_at: string; private: boolean }>(request);
    if (!b.starts_at || !b.ends_at || b.ends_at <= b.starts_at) return err(422, "validation_error", "End must be after start");
    const oh = { id: uid(3), starts_at: b.starts_at, ends_at: b.ends_at, private: Boolean(b.private) };
    l.open_houses.push(oh);
    return HttpResponse.json(oh, { status: 201 });
  }),
  http.get(`${BASE}/agent/listings/:id/insights`, ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = findListing(String(params.id));
    if (!l) return notFound("Listing");
    const seedN = l.id.charCodeAt(l.id.length - 1);
    const views_by_day = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(NOW.getTime() - (29 - i) * 86400_000);
      const wave = Math.sin((i + seedN) / 3.2) * 18 + (i > 24 ? 30 : 0);
      const views = Math.max(12, Math.round(60 + wave + ((i * 7 + seedN) % 23)));
      return { date: d.toISOString().slice(0, 10), views, saves: Math.max(0, Math.round(views / 14 + ((i + seedN) % 4) - 1)) };
    });
    const sold = db().listings.filter((s) => s.status === "SOLD" && haversine(s.location, l.location) < 25);
    const med = median(sold.map((s) => Math.round((s.sold_price_cents ?? 0) / (s.interior_sqft ?? 1)))) || (l.price_per_sqft_cents ?? 0);
    const mid = med * (l.interior_sqft ?? 0);
    return HttpResponse.json({
      views_by_day,
      showings: db().showings.filter((s) => s.listing.id === l.id).length || (l.stats?.showings ?? 0),
      offers: db().offers.filter((o) => o.listing.id === l.id).length,
      avg_offer_pct_of_list: db().offers.some((o) => o.listing.id === l.id) ? 0.946 : null,
      comparables_median_price_per_sqft_cents: med,
      suggested_price_range_cents: [Math.round((mid * 0.95) / 100_000_00) * 100_000_00, Math.round((mid * 1.06) / 100_000_00) * 100_000_00],
    });
  }),

  // ---------------------------------------------------------------- CRM
  http.get(`${BASE}/agent/leads`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const sp = new URL(request.url).searchParams;
    const stage = sp.get("stage");
    const q = sp.get("q")?.toLowerCase();
    const rows = db().leads.filter((l) => scopeAgent(g.user)(l.agent_id) && (!stage || l.stage === stage) && (!q || `${l.name} ${l.email}`.toLowerCase().includes(q)));
    return HttpResponse.json({ data: rows, next_cursor: null });
  }),
  http.get(`${BASE}/agent/pipeline`, ({ request }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const stages: LeadStage[] = ["NEW", "CONTACTED", "QUALIFIED", "TOURING", "OFFER", "UNDER_CONTRACT", "CLOSED_WON", "CLOSED_LOST"];
    const mine = db().leads.filter((l) => scopeAgent(g.user)(l.agent_id));
    return HttpResponse.json({
      stages: stages.map((stage) => {
        const leads = mine.filter((l) => l.stage === stage).sort((a, b) => b.score - a.score);
        return { stage, count: leads.length, value_cents: leads.reduce((s, l) => s + (l.budget_max_cents ?? 0), 0), leads };
      }),
    });
  }),
  http.get(`${BASE}/agent/leads/:id`, ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = db().leads.find((x) => x.id === params.id && scopeAgent(g.user)(x.agent_id));
    return l ? HttpResponse.json(l) : notFound("Lead");
  }),
  http.patch(`${BASE}/agent/leads/:id`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = db().leads.find((x) => x.id === params.id && scopeAgent(g.user)(x.agent_id));
    if (!l) return notFound("Lead");
    const patch = await body<Partial<Lead>>(request);
    Object.assign(l, patch, { last_activity_at: new Date().toISOString() });
    return HttpResponse.json(l);
  }),
  http.post(`${BASE}/agent/leads/:id/notes`, async ({ request, params }) => {
    const g = requireUser(request, ["AGENT", "BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const l = db().leads.find((x) => x.id === params.id && scopeAgent(g.user)(x.agent_id));
    if (!l) return notFound("Lead");
    const { body: text } = await body<{ body: string }>(request);
    if (!text?.trim()) return err(422, "validation_error", "Note cannot be empty");
    const note = { id: uid(9), body: text.trim(), created_at: new Date().toISOString() };
    l.notes.unshift(note);
    l.last_activity_at = note.created_at;
    return HttpResponse.json(l, { status: 201 });
  }),

  // ---------------------------------------------------------------- brokerage
  http.get(`${BASE}/broker/overview`, ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
    const volume_by_month = months.map((month, i) => {
      const volume = Math.round((42 + Math.sin(i / 1.7) * 14 + i * 4.2 + (i % 3) * 6) * 1_000_000) * 100;
      return { month, volume_cents: i === 11 ? Math.round(volume * 0.18) : volume, gci_cents: Math.round(volume * 0.025 * (i === 11 ? 0.18 : 1)), deals: Math.max(1, Math.round(volume / 100 / 11_000_000)) };
    });
    const listings = db().listings;
    const by = (s: Listing["status"]) => listings.filter((l) => l.status === s).length;
    const active = listings.filter((l) => l.status === "ACTIVE");
    return HttpResponse.json({
      kpis: {
        gci_ytd_cents: volume_by_month.reduce((s, m) => s + m.gci_cents, 0),
        volume_ytd_cents: volume_by_month.reduce((s, m) => s + m.volume_cents, 0),
        active_listings: active.length,
        under_contract: by("UNDER_CONTRACT"),
        avg_days_on_market: Math.round(active.reduce((s, l) => s + l.days_on_market, 0) / Math.max(1, active.length)),
        conversion_rate: 0.184,
      },
      volume_by_month,
      leaderboard: db()
        .brokerAgents.map((a) => ({
          agent: { id: a.id, name: a.name, email: a.email, avatar_url: a.photo_url, slug: a.slug ?? undefined, photo_url: a.photo_url },
          volume_cents: a.volume_ytd_cents,
          deals: a.deals_ytd,
          gci_cents: Math.round(a.volume_ytd_cents * 0.025),
        }))
        .sort((a, b) => b.volume_cents - a.volume_cents),
      listings_by_status: { DRAFT: by("DRAFT"), COMING_SOON: by("COMING_SOON"), ACTIVE: by("ACTIVE"), UNDER_CONTRACT: by("UNDER_CONTRACT"), SOLD: by("SOLD"), OFF_MARKET: by("OFF_MARKET") },
    });
  }),
  http.get(`${BASE}/broker/agents`, ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().brokerAgents, next_cursor: null });
  }),
  http.post(`${BASE}/broker/agents`, async ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const b = await body<{ name: string; email: string; title: string; commission_split_bps: number }>(request);
    if (!b.name || !b.email) return err(422, "validation_error", "Name and email are required");
    if (db().brokerAgents.some((a) => a.email === b.email)) return err(409, "conflict", "This agent is already on the roster");
    const split = b.commission_split_bps ?? 7000;
    const a: BrokerAgent = { id: uid(2), name: b.name, email: b.email, phone: null, role: "AGENT", created_at: new Date().toISOString(), title: b.title ?? "Associate Agent", photo_url: null, slug: null, commission_split_bps: split, active: true, active_listings: 0, deals_closed: 0, sales_volume_cents: 0, volume_ytd_cents: 0, deals_ytd: 0 };
    db().brokerAgents.push(a);
    return HttpResponse.json({ id: a.id, name: a.name, email: a.email, commission_split_bps: split, temporary_password: "Aurum-demo-invite1" }, { status: 201 });
  }),
  http.patch(`${BASE}/broker/agents/:id`, async ({ request, params }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const a = db().brokerAgents.find((x) => x.id === params.id);
    if (!a) return notFound("Agent");
    const b = await body<{ commission_split_bps?: number; active?: boolean }>(request);
    if (b.commission_split_bps !== undefined && (b.commission_split_bps < 0 || b.commission_split_bps > 10000)) return err(422, "validation_error", "Split must be between 0% and 100%");
    Object.assign(a, b);
    return HttpResponse.json({ id: a.id, name: a.name, email: a.email, active: a.active, commission_split_bps: a.commission_split_bps });
  }),
  http.get(`${BASE}/broker/commissions`, ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const period = new URL(request.url).searchParams.get("period");
    const rows = db().commissions.filter((c) => !period || c.occurred_at.startsWith(period)).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    const sum = (k: "total_cents" | "agent_cents" | "brokerage_cents" | "referral_cents") => rows.reduce((s, r) => s + r[k], 0);
    return HttpResponse.json({ period, data: rows, totals: { gci_cents: sum("total_cents"), agent_cents: sum("agent_cents"), brokerage_cents: sum("brokerage_cents"), referral_cents: sum("referral_cents") } });
  }),
  http.get(`${BASE}/ledger/accounts`, ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN", "PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const orgId = g.user.organization?.id;
    const agentIds = new Set(db().users.filter((u) => u.organization?.id === orgId).map((u) => u.id));
    return HttpResponse.json({ data: db().ledgerAccounts.filter((a) => a.owner_id === orgId || agentIds.has(a.owner_id)), next_cursor: null });
  }),
  http.get(`${BASE}/ledger/accounts/:id/entries`, ({ request, params }) => {
    const g = requireUser(request, ["BROKER_ADMIN", "PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const url = new URL(request.url);
    const rows = db().ledgerEntries.filter((e) => e.account_id === params.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return HttpResponse.json(paginate(rows, url, 50));
  }),

  // ---------------------------------------------------------------- property management
  http.get(`${BASE}/pm/overview`, ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const units = db().properties.flatMap((p) => p.units);
    const occupied = units.filter((u) => u.status === "OCCUPIED").length;
    const invoices = db().invoices;
    const current = invoices.filter((i) => i.period === "2026-12");
    const monthsList = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
    const byStatus: Partial<Record<MaintenanceRequest["status"], number>> = {};
    for (const m of db().maintenance) byStatus[m.status] = (byStatus[m.status] ?? 0) + 1;
    return HttpResponse.json({
      kpis: {
        units: units.length,
        occupancy_rate: occupied / units.length,
        rent_roll_cents: db().leases.filter((l) => l.status === "ACTIVE").reduce((s, l) => s + l.rent_cents, 0),
        collected_this_month_cents: current.filter((i) => i.status === "PAID").reduce((s, i) => s + i.amount_cents, 0),
        overdue_cents: invoices.filter((i) => i.status === "OVERDUE").reduce((s, i) => s + i.amount_cents + i.late_fee_cents, 0),
        open_maintenance: db().maintenance.filter((m) => !["RESOLVED", "CLOSED"].includes(m.status)).length,
      },
      collections_by_month: monthsList.map((month) => {
        const rows = invoices.filter((i) => i.period === month);
        return { month, billed_cents: rows.reduce((s, i) => s + i.amount_cents, 0), collected_cents: rows.filter((i) => i.status === "PAID").reduce((s, i) => s + i.amount_cents, 0) };
      }),
      maintenance_by_status: byStatus,
    });
  }),
  http.get(`${BASE}/pm/properties`, ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().properties, next_cursor: null });
  }),
  http.post(`${BASE}/pm/properties`, async ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const b = await body<Partial<(ReturnType<typeof db>)["properties"][number]>>(request);
    if (!b.name) return err(422, "validation_error", "Name is required");
    const p = {
      id: uid(10),
      organization_id: g.user.organization?.id ?? "",
      owner: b.owner ?? { name: "", email: "" },
      listing_id: null,
      name: b.name,
      address: b.address ?? { line1: "", city: "", state: "", zip: "", country: "US", neighborhood: "" },
      location: b.location ?? { lat: 34.07, lng: -118.4 },
      units: [],
      management_fee_bps: b.management_fee_bps ?? 800,
      cover_url: null,
    };
    db().properties.push(p);
    return HttpResponse.json(p, { status: 201 });
  }),
  http.get(`${BASE}/pm/properties/:id`, ({ request, params }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const p = db().properties.find((x) => x.id === params.id);
    return p ? HttpResponse.json(p) : notFound("Property");
  }),
  http.post(`${BASE}/pm/properties/:id/units`, async ({ request, params }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const p = db().properties.find((x) => x.id === params.id);
    if (!p) return notFound("Property");
    const b = await body<{ label: string; beds: number; baths: number; sqft: number; rent_cents: number }>(request);
    if (!b.label) return err(422, "validation_error", "Label is required");
    const u = { id: uid(10), label: b.label, beds: b.beds ?? 0, baths: b.baths ?? 0, sqft: b.sqft ?? 0, rent_cents: b.rent_cents ?? 0, status: "VACANT" as const };
    p.units.push(u);
    return HttpResponse.json(u, { status: 201 });
  }),
  http.get(`${BASE}/pm/leases`, ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().leases, next_cursor: null });
  }),
  http.post(`${BASE}/pm/leases`, async ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const b = await body<{ unit_id: string; tenant_email: string; start_date: string; end_date: string; rent_cents: number; deposit_cents: number; due_day: number }>(request);
    const prop = db().properties.find((p) => p.units.some((u) => u.id === b.unit_id));
    const u = prop?.units.find((x) => x.id === b.unit_id);
    if (!prop || !u) return err(422, "validation_error", "Unknown unit");
    if (!b.tenant_email || !b.start_date || !b.end_date || b.end_date <= b.start_date) return err(422, "validation_error", "Tenant email and a valid term are required");
    const tenant = db().users.find((x) => x.email === b.tenant_email);
    const lease = {
      id: uid(11),
      unit: { id: u.id, label: u.label, beds: u.beds, baths: u.baths, sqft: u.sqft },
      property: { id: prop.id, name: prop.name, city: prop.address.city, cover_url: prop.cover_url },
      tenant: tenant ? summary(tenant) : { id: uid(2), name: b.tenant_email.split("@")[0] ?? b.tenant_email, email: b.tenant_email, avatar_url: null, phone: null },
      start_date: b.start_date,
      end_date: b.end_date,
      rent_cents: b.rent_cents,
      deposit_cents: b.deposit_cents,
      due_day: b.due_day ?? 1,
      status: "DRAFT" as const,
      autopay: false,
    };
    db().leases.push(lease);
    return HttpResponse.json(lease, { status: 201 });
  }),
  http.post(`${BASE}/pm/leases/:id/:action`, ({ request, params }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const lease = db().leases.find((l) => l.id === params.id);
    if (!lease) return notFound("Lease");
    const u = db().properties.flatMap((p) => p.units).find((x) => x.id === lease.unit.id);
    if (params.action === "activate") {
      if (lease.status !== "DRAFT") return err(409, "invalid_state", `Lease is ${lease.status}`);
      lease.status = "ACTIVE";
      if (u) u.status = "OCCUPIED";
    } else if (params.action === "end") {
      if (lease.status !== "ACTIVE") return err(409, "invalid_state", `Lease is ${lease.status}`);
      lease.status = "ENDED";
      if (u) u.status = "VACANT";
    } else return notFound("Action");
    return HttpResponse.json(lease);
  }),
  http.get(`${BASE}/pm/rent-invoices`, ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const sp = new URL(request.url).searchParams;
    const status = sp.get("status");
    const period = sp.get("period");
    const rows = db()
      .invoices.filter((i) => (!status || i.status === status) && (!period || i.period === period))
      .sort((a, b) => b.period.localeCompare(a.period) || (a.property?.name ?? "").localeCompare(b.property?.name ?? ""));
    return HttpResponse.json({ data: rows, next_cursor: null });
  }),
  http.post(`${BASE}/pm/rent-invoices/generate`, async ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const { period } = await body<{ period: string }>(request);
    if (!/^\d{4}-\d{2}$/.test(period ?? "")) return err(422, "validation_error", "Period must be YYYY-MM");
    let created = 0;
    for (const lease of db().leases.filter((l) => l.status === "ACTIVE")) {
      if (db().invoices.some((i) => i.lease_id === lease.id && i.period === period)) continue; // idempotent per lease+period
      const inv: RentInvoice = {
        id: uid(12),
        lease_id: lease.id,
        period,
        amount_cents: lease.rent_cents,
        late_fee_cents: 0,
        status: "OPEN",
        due_date: `${period}-${String(lease.due_day).padStart(2, "0")}`,
        paid_at: null,
        payment_intent_client_secret: null,
        total_due_cents: lease.rent_cents,
        tenant: lease.tenant,
        unit: { id: lease.unit.id, label: lease.unit.label },
        property: { id: lease.property.id, name: lease.property.name, city: lease.property.city },
      };
      db().invoices.push(inv);
      created += 1;
    }
    return HttpResponse.json({ period, created, skipped: db().leases.filter((l) => l.status === "ACTIVE").length - created });
  }),
  http.get(`${BASE}/pm/maintenance`, ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const status = new URL(request.url).searchParams.get("status");
    return HttpResponse.json({ data: db().maintenance.filter((m) => !status || m.status === status), next_cursor: null });
  }),
  http.patch(`${BASE}/pm/maintenance/:id`, async ({ request, params }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const m = db().maintenance.find((x) => x.id === params.id);
    if (!m) return notFound("Maintenance request");
    const b = await body<Partial<MaintenanceRequest>>(request);
    Object.assign(m, b);
    if (b.status && ["RESOLVED", "CLOSED"].includes(b.status)) m.resolved_at ??= new Date().toISOString();
    if (m.tenant) notify(m.tenant.id, "Maintenance update", `${m.title}: ${m.status.toLowerCase().replace("_", " ")}.`, "/account/maintenance", "maintenance.updated");
    return HttpResponse.json(m);
  }),
  http.get(`${BASE}/pm/owner-statements`, ({ request }) => {
    const g = requireUser(request, ["PROPERTY_MANAGER"]);
    if ("res" in g) return g.res;
    const sp = new URL(request.url).searchParams;
    const period = sp.get("period") ?? "2026-11";
    const propertyId = sp.get("property_id");
    const props = db().properties.filter((p) => !propertyId || p.id === propertyId);
    const statements = props.map((p) => {
      const unitIds = new Set(p.units.map((u) => u.id));
      const leaseIds = new Set(db().leases.filter((l) => unitIds.has(l.unit.id)).map((l) => l.id));
      const paid = db().invoices.filter((i) => leaseIds.has(i.lease_id) && i.period === period && i.status === "PAID");
      const rent = paid.reduce((s, i) => s + i.amount_cents, 0);
      const fee = Math.round((rent * p.management_fee_bps) / 10000);
      const maint = db().maintenance.filter((m) => m.property.id === p.id && m.cost_cents).reduce((s, m) => s + (m.cost_cents ?? 0), 0);
      return {
        property_id: p.id,
        period,
        rent_collected_cents: rent,
        management_fee_cents: fee,
        maintenance_cents: maint,
        net_to_owner_cents: rent - fee - maint,
        lines: [
          ...paid.map((i) => ({ date: i.paid_at ?? `${i.due_date}T12:00:00.000Z`, kind: "RENT_COLLECTED", memo: `Rent ${i.period} — Unit ${i.unit.label}`, amount_cents: i.amount_cents, transaction_id: uid(15) })),
          { date: `${period}-28T12:00:00.000Z`, kind: "MANAGEMENT_FEE", memo: `Management fee (${(p.management_fee_bps / 100).toFixed(1)}%)`, amount_cents: -fee, transaction_id: uid(15) },
          ...(maint ? [{ date: `${period}-20T12:00:00.000Z`, kind: "MAINTENANCE_EXPENSE", memo: "Maintenance & repairs", amount_cents: -maint, transaction_id: uid(15) }] : []),
        ],
      };
    });
    return statements[0] && propertyId ? HttpResponse.json(statements[0]) : notFound("Property");
  }),

  // ---------------------------------------------------------------- integrations
  http.get(`${BASE}/integrations/webhook-endpoints`, ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    return HttpResponse.json({ data: db().webhookEndpoints, next_cursor: null });
  }),
  http.post(`${BASE}/integrations/webhook-endpoints`, async ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const b = await body<{ url: string; events: string[] }>(request);
    if (!b.url?.startsWith("https://")) return err(422, "validation_error", "Endpoint URL must use https://");
    if (!b.events?.length) return err(422, "validation_error", "Select at least one event");
    const secret = `whsec_${Array.from({ length: 48 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`;
    const ep = { id: uid(17), url: b.url, events: b.events, active: true, secret, created_at: new Date().toISOString() };
    db().webhookEndpoints.push({ ...ep, secret: `${secret.slice(0, 10)}…` });
    return HttpResponse.json(ep, { status: 201 });
  }),
  http.get(`${BASE}/integrations/webhook-deliveries`, ({ request }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const status = new URL(request.url).searchParams.get("status");
    return HttpResponse.json({ data: db().webhookDeliveries.filter((d) => !status || d.status === status), next_cursor: null });
  }),
  http.post(`${BASE}/integrations/webhook-deliveries/:id/retry`, ({ request, params }) => {
    const g = requireUser(request, ["BROKER_ADMIN"]);
    if ("res" in g) return g.res;
    const d = db().webhookDeliveries.find((x) => x.id === params.id);
    if (!d) return notFound("Delivery");
    if (d.status !== "FAILED" && d.status !== "DEAD") return err(409, "invalid_state", "Only FAILED or DEAD deliveries can be retried");
    d.status = "PENDING";
    d.next_attempt_at = new Date().toISOString();
    setTimeout(() => {
      d.attempts += 1;
      d.status = "SUCCEEDED";
      d.last_status_code = 200;
      d.last_error = null;
      d.delivered_at = new Date().toISOString();
      d.next_attempt_at = null;
    }, 2000);
    return HttpResponse.json(d, { status: 202 });
  }),
];

/** Convenience for tests: log in a demo user and return a bearer header. */
export function bearerFor(email = CLIENT.email) {
  const user = db().users.find((u) => u.email === email)!;
  return { Authorization: `Bearer ${mockToken(user, "access", 3600)}` };
}

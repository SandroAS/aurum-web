# Aurum — web

**Aurum** is a luxury real-estate platform for a tech-and-media driven brokerage. This repository is the Next.js front end: an editorial public site for extraordinary homes, plus four role-based workspaces — a client portal, an agent workspace, a brokerage console and a property-management console — on one design system.

It implements the shared contract in [`../aurum-api/docs/API_CONTRACT.md`](../aurum-api/docs/API_CONTRACT.md) and runs either against the NestJS backend (`aurum-api`) or **standalone**, with every endpoint served by in-process [MSW](https://mswjs.io) handlers over a seeded demo world.

> Stack: Next.js 15 (App Router, RSC) · React 19 · TypeScript (strict) · Tailwind CSS v4 + shadcn/ui (Radix) · TanStack Query · nuqs · react-hook-form + zod · MapLibre GL (`react-map-gl/maplibre`) · Recharts · dnd-kit · framer-motion · sonner · openapi-fetch · MSW · Vitest + Testing Library · Playwright

---

## Contents

- [Persona tour](#persona-tour)
- [Architecture](#architecture)
- [Architecture decisions](#architecture-decisions)
- [Folder structure](#folder-structure)
- [Running it](#running-it)
- [Demo accounts](#demo-accounts)
- [Testing](#testing)
- [Screenshots](#screenshots)
- [Known limitations](#known-limitations)

---

## Persona tour

| Persona | Sign in as | What to try |
| --- | --- | --- |
| **Visitor** | — | Home → a curated collection → `/search` (drag the map with *Search as I move the map*, filter by price/beds/features — the URL is the state) → open a listing: gallery lightbox, mortgage calculator, CMA chart, open houses. Open a **Private exclusive** to see the blurred teaser. |
| **Buyer** | `client@aurum.dev` | Dashboard → *Offers*: a live negotiation thread (v1 → counter → v3); counter or accept the agent's terms. *Deals & escrow*: milestone stepper, e-sign a disclosure, fund earnest money (mock payment settles via a fake webhook in ~3 s). On a private exclusive: request access → sign the NDA. Request a showing with a slot picker. Save a search. |
| **Tenant** | `tenant@aurum.dev` | *Lease & rent*: lease summary, autopay toggle, pay the open invoice (idempotent). *Maintenance*: file a request with photos. |
| **Agent** | `olivia@aurum.dev` | KPI dashboard → *Pipeline*: drag leads across the Kanban (keyboard works too), open a lead drawer, add notes/tasks → *Showings* calendar: confirm / reschedule / decline → *Listings*: create a listing with the wizard (media manager, map pin, open houses, status state machine) and read its insights (views, saves, suggested price range) → *Offers* inbox with counter flow → *Deals* board: tick milestones, close a deal (posts commission to the ledger) → *Private access* approvals. |
| **Broker admin** | `broker@aurum.dev` | Overview (GCI & volume by month, leaderboard, listings by status) → *Agents* (invite, commission split) → *Commissions* (ledger-backed postings) → *Ledger* explorer (double-entry, every transaction nets to zero) → *Integrations*: webhook endpoints, deliveries with retry/DLQ. Also has the org-wide agent workspace. |
| **Property manager** | `manager@aurum.dev` | Occupancy & rent-roll KPIs → properties & units → leases (activate / end) → rent invoices (*Generate for period* is idempotent per lease + period) → maintenance board (drag between statuses, assign vendors) → owner statements (print-ready). |

All demo users share the password **`Aurum!2026`** and the login page has one-click buttons for each of them.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    RSCOut["Streamed HTML + RSC payload"]
    Islands["Client islands<br/>TanStack Query · nuqs · MapLibre · dnd-kit"]
  end

  subgraph Next["Next.js server (App Router)"]
    MW["middleware.ts<br/>route protection by role<br/>proactive token refresh"]
    RSC["Server Components<br/>public pages: publicApi() + revalidate<br/>portals: serverApi() + prefetch → HydrationBoundary"]
    BFF["Route handlers (BFF)<br/>/api/auth/login · logout · refresh · session<br/>/api/proxy/[...path]"]
    UP["upstreamFetch()<br/>single egress point"]
    MSW["MSW handlers<br/>(NEXT_PUBLIC_API_MOCKING=true)"]
  end

  API[("aurum-api · NestJS<br/>/api/v1 · OpenAPI /docs-json")]

  Browser -- "page request (httpOnly cookies)" --> MW --> RSC
  RSC --> UP
  Islands -- "fetch /api/proxy/* (same-origin, cookies)" --> BFF
  Islands -- "POST /api/auth/*" --> BFF
  BFF -- "Authorization: Bearer (from cookie)<br/>401 → refresh → retry once" --> UP
  UP -- "real mode" --> API
  UP -. "mock mode (in-process getResponse)" .-> MSW
  RSC --> RSCOut
```

### Data fetching & caching strategy

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant N as Next server (RSC)
  participant P as BFF /api/proxy
  participant A as Aurum API

  Note over N,A: Public pages (SEO): anonymous + cached
  B->>N: GET /listings/the-roxbury-residence
  N->>A: GET /listings/{slug} (next.revalidate = 60s, tag "catalog")
  A-->>N: Listing (no per-user fields)
  N-->>B: Streamed HTML + JSON-LD (RealEstateListing)
  B->>P: GET /me/favorites (TanStack Query, only if signed in)
  P->>A: + Bearer from httpOnly cookie
  A-->>B: favorites → heart state hydrates client-side

  Note over N,A: Portals: per-user, never cached
  B->>N: GET /agent/pipeline (cookies)
  N->>A: GET /agent/pipeline (Bearer, no-store)
  N-->>B: HTML + dehydrated query cache (HydrationBoundary)
  B->>P: PATCH /agent/leads/{id} (optimistic update first)
  P->>A: forward; on 401 refresh tokens and retry once
  A-->>B: 200 → invalidate qk.pipeline
```

- **Public, SEO-critical pages** (`/`, `/search`, `/listings/[slug]`, `/agents`, `/neighborhoods`) are Server Components that call the API anonymously through `publicApi()` with `next: { revalidate }`. The HTML is identical for every visitor, so it is cacheable (ISR-style) and crawlable; per-user bits (`is_favorite`, private-access status) are layered on in the browser with TanStack Query.
- **Portals** prefetch with `serverApi()` (bearer from the httpOnly cookie, `no-store`) into a per-request `QueryClient`, then hand the dehydrated cache to client islands via `<HydrationBoundary>`. Islands own mutations, optimistic updates and polling (e.g. payment status while `PROCESSING`).
- **All browser traffic is same-origin** (`/api/proxy/*` and `/api/auth/*`), so there is no CORS surface and tokens never reach JavaScript.
- Query keys live in one factory (`src/lib/query-keys.ts`) so invalidation is explicit and reviewable.

---

## Architecture decisions

| Decision | Why | Trade-offs |
| --- | --- | --- |
| **App Router + RSC for SEO pages, client islands for interactivity** | Listing and search pages must be fast, crawlable and shareable. RSC renders them on the server with zero client JS for static parts; `generateMetadata` + JSON-LD `RealEstateListing` + `sitemap.ts`/`robots.ts` cover SEO. Maps, filters, Kanban and dialogs are isolated client components. | Two mental models (server vs client components) and serialization boundaries; per-user data on public pages arrives after hydration rather than in the first paint. |
| **BFF with httpOnly cookies instead of tokens in `localStorage`** | XSS can't exfiltrate tokens; refresh-token rotation stays server-side; the browser only talks to its own origin. Middleware refreshes proactively before render, and the proxy transparently refreshes-and-retries once on 401. | An extra hop for client calls; the BFF must stay thin (header allow-list, no business logic) and CSRF relies on `SameSite=Lax` + JSON-only endpoints. A role hint cookie drives routing, but **authorization is always enforced by the API**. |
| **TanStack Query + RSC hydration** | Server-render with real data, then let the client own caching, background refetch, optimistic updates (pipeline drag, favorites) and polling — without a global store. | Some duplication between server prefetch and client query definitions; mitigated by shared query keys and one typed client. |
| **OpenAPI-typed client (`openapi-fetch`)** | `npm run api:types` turns the backend's OpenAPI document (`../aurum-api/openapi.json`, or `/docs-json` of a running API) into `schema.gen.ts`. `client.ts` types every call with the generated `paths`, and every resource type in `src/lib/api/types.ts` is derived from the generated `components` (no hand-restated fields), so a contract change surfaces as a type error at the call site — and in the MSW mocks, which are typed with the same aliases. | Generated types are only as good as the backend's zod schemas; regenerating is a manual step after API changes. |
| **nuqs for URL state** | Search filters, sort, bbox and selected offer live in the URL: shareable, back-button friendly, SSR-readable (`createLoader` on the server, `useQueryStates` on the client with the *same* parsers). Dollars in the URL, cents in the API (`toListingQuery`). | URL length limits for very large filter sets; debouncing needed for map moves. |
| **MapLibre GL instead of Google Maps** | Open-source WebGL renderer with free, key-less vector tiles (OpenFreeMap). No billing, no API key leaks, full style control for a luxury aesthetic. Price-pill markers + `supercluster` clustering + bbox search. | No Street View/Places; tile CDN SLA is community-grade — production would self-host tiles or use a paid MapLibre-compatible provider. |
| **shadcn/ui ownership model** | Components are copied into `src/components/ui` and themed with OKLCH tokens (ivory/ink/champagne gold, dark mode). We own the code — accessibility from Radix, aesthetics from us, no upstream breaking changes. | We maintain the primitives ourselves; upgrades are manual diffs. |
| **MSW for tests *and* dev** | One set of contract handlers (`src/mocks/handlers.ts`) backs Vitest, Playwright and a fully demoable `NEXT_PUBLIC_API_MOCKING=true` mode. In mock mode the BFF resolves requests **in-process** with MSW's `getResponse`, so server components, route handlers and the browser share one mutable world (move a lead → it stays moved). | Mocks can diverge from the real API — the handlers are written against the contract and the contract tests (`src/mocks/handlers.test.ts`) pin the important behaviours (teasers, idempotency, negotiation turns, balanced ledger). |
| **Playwright** | Real browser e2e against a production build: login via the BFF, search → listing → showing, drag-and-drop in the pipeline, broker overview, cookie hygiene. The same tool generates the README screenshots for every persona. | Slower than unit tests, so e2e stays a thin smoke layer. |
| **Performance** | `next/image` (AVIF/WebP, responsive `sizes`, priority hero), `next/font` (Playfair Display + Inter, no layout shift), streaming with `loading.tsx` skeletons and Suspense boundaries, route segment caching with `revalidate` on catalog pages, maps loaded with `next/dynamic({ ssr: false })`, `optimizePackageImports` for icon/chart libraries. | Hotlinked Unsplash images depend on a third-party CDN; a production setup would proxy through an image CDN. |

| **Coverage gate on unit/component tests, pages on e2e** | Interactive logic lives in client components, hooks, the BFF and middleware, which Vitest can cover fast and deterministically. Server Components pages mostly compose data and are better proven in a real browser against a real build. | Two tools to read coverage from; the Vitest number deliberately excludes page files instead of inflating with shallow renders. |
| **Standalone Docker image** | `output: "standalone"` traces only the files the server needs: small, non-root runtime image, same artifact locally and in ECS/Kubernetes. | Enabled through `NEXT_OUTPUT=standalone` in the image build so `next start` keeps working for local runs. |

### Other details worth calling out

- **Money** is integer cents end-to-end (`*_cents`), formatted only at the edge (`src/lib/format.ts`).
- **Idempotency**: offers, earnest money and rent payments send an `Idempotency-Key` (one per user attempt), so double-clicks and retries can't double-charge.
- **Motion**: CSS keyframes (Ken Burns hero, IntersectionObserver reveals) on the public site and framer-motion page transitions in the workspaces, all disabled under `prefers-reduced-motion`.
- **Accessibility**: semantic landmarks, skip links, labelled form controls, focus-visible rings, keyboard-accessible Kanban (dnd-kit `KeyboardSensor`), dialogs/menus from Radix, `prefers-reduced-motion` respected.
- **Error handling**: API errors are normalised into `ApiError { status, code, details }` (contract error envelope) and surfaced through toasts, inline form errors, `error.tsx` boundaries and empty states.

---

## Folder structure

```text
aurum-web/
├── .github/workflows/ci.yml       # lint · typecheck · unit · build · Playwright (mock API)
├── docs/screenshots/              # README gallery (npm run screenshots, captured against the real API)
├── e2e/                           # Playwright smoke specs + screenshots.spec.ts
├── scripts/generate-api-types.mjs # npm run api:types (openapi-typescript)
├── src/
│   ├── app/
│   │   ├── (site)/                # public site: home, search, listings/[slug], agents, neighborhoods
│   │   ├── account/               # client portal (buyer + tenant)
│   │   ├── agent/                 # agent workspace
│   │   ├── broker/                # brokerage console
│   │   ├── manage/                # property-management console
│   │   ├── login/                 # sign-in with one-click demo accounts
│   │   ├── api/auth/*             # BFF: login · logout · refresh · session · register
│   │   ├── api/proxy/[...path]/   # BFF: authenticated proxy with refresh-and-retry
│   │   ├── sitemap.ts · robots.ts
│   │   └── layout.tsx · globals.css (design tokens)
│   ├── components/
│   │   ├── ui/                    # shadcn/ui primitives (owned)
│   │   ├── site/ search/ listing/ map/        # public experience
│   │   ├── account/ payments/                 # client portal
│   │   ├── agent/                             # agent workspace
│   │   ├── broker/ manage/ ledger/            # consoles
│   │   ├── offers/ deals/ charts/ common/ shell/ auth/
│   ├── lib/
│   │   ├── api/                   # types · schema (openapi paths) · client · server · browser · upstream · errors
│   │   ├── auth/                  # cookies, session hint, refresh
│   │   ├── schemas/               # zod schemas (offer terms…)
│   │   ├── search-params.ts       # nuqs URL contract for /search
│   │   ├── format.ts · labels.ts · mortgage.ts · pipeline.ts · query-keys.ts
│   ├── mocks/                     # MSW handlers, seeded demo world, in-process dispatcher
│   ├── test/                      # Testing Library helpers
│   └── middleware.ts              # role-based route protection + proactive refresh
└── playwright.config.ts · playwright.screenshots.config.ts · vitest.config.mts
```

---

## Running it

Requirements: **Node 22.11+** and npm.

```bash
npm install
cp .env.example .env.local
```

### Standalone (no backend) — MSW mock API

```bash
npm run dev:mock          # = NEXT_PUBLIC_API_MOCKING=true next dev
# open http://localhost:3000 and use a one-click demo account
```

A production build in mock mode: `npm run build:mock && npm run start:mock`.

### With the real backend

```bash
# in ../aurum-api
docker compose up -d db && npm run db:migrate && npm run db:seed && npm run dev   # API + workers on :4000

# here
API_URL=http://localhost:4000/api/v1 npm run dev
npm run api:types         # regenerate src/lib/api/schema.gen.ts from ../aurum-api/openapi.json (else /docs-json)
npm run typecheck         # any contract drift shows up here
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_URL` | `http://localhost:4000/api/v1` | Server-side base URL of the Aurum API (never exposed to the browser). |
| `NEXT_PUBLIC_API_MOCKING` | `false` | `true` serves every endpoint from the in-process MSW handlers. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | — | When set, earnest-money and rent payments render Stripe Elements with the API's `payment_intent_client_secret`; otherwise a clearly-labelled mock payment step is shown (the API's `PAYMENTS_MODE=mock` settles it). |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Canonical URLs, sitemap and JSON-LD. |

### In Docker (whole stack)

This repo ships a multi-stage `Dockerfile` (Next.js `output: "standalone"`, non-root, ~150 MB runtime). The API repo's compose file builds it as the `web` service next to `db`, `api` and `worker`:

```bash
# in ../aurum-api
docker compose --profile web up --build -d && docker compose run --rm seed
# open http://localhost:3000
```

---

## Demo accounts

| Email | Role | Notes |
| --- | --- | --- |
| `client@aurum.dev` | CLIENT (buyer) | Favorites, saved searches, showings, an offer in negotiation, a deal in escrow, approved access to one private exclusive |
| `tenant@aurum.dev` | CLIENT (tenant) | Active lease, open invoice, maintenance tickets |
| `olivia@aurum.dev` | AGENT | Beverly Hills / Bel Air / Malibu book, CRM pipeline, offers, deals |
| `broker@aurum.dev` | BROKER_ADMIN | Aurum Estates — org-wide views, commissions, ledger, webhooks |
| `manager@aurum.dev` | PROPERTY_MANAGER | Aurum Residential — 3 properties, 10 units |

Password for all: **`Aurum!2026`**.

---

## Testing

```bash
npm run lint         # ESLint (next/core-web-vitals + typescript)
npm run typecheck    # tsc --noEmit, strict + noUncheckedIndexedAccess
npm test             # Vitest + Testing Library + MSW
npm run e2e          # Playwright smoke against a mock-mode production build
npm run screenshots  # README gallery against a running app at BASE_URL (default http://localhost:3000)
```

```bash
npm run test:coverage  # Vitest with v8 coverage (coverage/index.html); fails under the thresholds
```

**Current numbers:** 481 tests in 80 files, all green.

| Metric | Coverage | CI floor |
| --- | --- | --- |
| Lines / statements | **98.8%** | 95% |
| Branches | **89.1%** | 85% |
| Functions | **87.0%** | 84% |

Scope of the gate: everything in `src/` (components, hooks, `lib`, the BFF route handlers and `middleware.ts`) except generated types, the MSW world and RSC page/layout files, which are exercised by Playwright against a production build instead. Component tests render with the real providers, talk to the contract MSW handlers through the same `/api/proxy` path the browser uses, and assert what users see and the exact request sent (including `Idempotency-Key` reuse on retry).

Security-relevant cases covered by the BFF/middleware suites: tokens never appear in JSON bodies or JS, the proxy refuses `auth/*` and dot-segment paths (`../v1/auth/login`), header allow-lists in both directions, refresh-and-retry exactly once on 401, cookies cleared when refresh fails, and open-redirect attempts (`?next=//evil.test`, `/\evil.test`) are rejected.

What the unit/component suite covers:

- **Filters ↔ URL** — `toListingQuery`/`fromListingQuery` round-trips and `useQueryStates(searchParsers)` reading and writing the URL (nuqs testing adapter).
- **Mortgage calculator** — amortization maths and the calculator component.
- **Offer form validation** — zod business rules (earnest money band, cash vs financing contingency, minimum down payment, closing date) and the `OfferTermsFields` interaction.
- **Money formatting** — cents → `$38,500,000` / `$38.5M`, negative ledger balances.
- **Pipeline drag logic** — the pure `moveLead` used for optimistic updates and drop-target resolution.
- **Contract tests for the mock API** — auth + refresh rotation, filters, private-exclusive teasers, idempotent offers, negotiation turn rules, NDA-before-approval, idempotent invoice generation, role scoping, balanced double-entry ledger.

Playwright smoke specs: public search → listing → request a showing (as client), agent drags a lead across the pipeline, broker overview, route protection and httpOnly-cookie hygiene.

---

## Screenshots

> Captured with `npm run screenshots` (Playwright, 1440×900 @2x; listing also at 390×844) against the **real stack running as containers**: `db`, `api`, `worker` and this app's standalone image from `docker compose --profile web up` in `aurum-api`, with the seeded demo world. The spec discovers pages through the UI, so it also runs against `npm run dev:mock`.

| | |
| --- | --- |
| **Home** ![Home](docs/screenshots/01-home.png) | **Search + map** ![Search with map](docs/screenshots/02-search-map.png) |
| **Listing detail** ![Listing detail](docs/screenshots/03-listing-detail.png) | **Private exclusive teaser** ![Private exclusive teaser](docs/screenshots/04-private-exclusive-teaser.png) |
| **Client dashboard** ![Client dashboard](docs/screenshots/05-client-dashboard.png) | **Offer negotiation** ![Offer negotiation](docs/screenshots/06-offer-negotiation.png) |
| **Deal escrow tracker** ![Deal escrow tracker](docs/screenshots/07-deal-escrow-tracker.png) | **Tenant rent** ![Tenant rent](docs/screenshots/08-tenant-rent.png) |
| **Agent dashboard** ![Agent dashboard](docs/screenshots/09-agent-dashboard.png) | **CRM pipeline** ![CRM pipeline](docs/screenshots/10-crm-pipeline.png) |
| **Agent showings** ![Agent showings](docs/screenshots/11-agent-showings.png) | **Broker overview** ![Broker overview](docs/screenshots/12-broker-overview.png) |
| **Ledger-backed commissions** ![Commissions](docs/screenshots/13-ledger-commissions.png) | **Integrations / webhooks** ![Integrations](docs/screenshots/14-integrations-webhooks.png) |
| **Property-management overview** ![PM overview](docs/screenshots/15-pm-overview.png) | **Maintenance board** ![Maintenance board](docs/screenshots/16-maintenance-board.png) |
| **Listing on mobile** ![Listing on mobile](docs/screenshots/17-listing-mobile.png) | |

---

## Known limitations

- `src/lib/api/schema.gen.ts` is committed output: re-run `npm run api:types` after backend changes. The BFF forwards array filters as repeated keys (`property_type=A&property_type=B`).
- Photo uploads (maintenance requests, listing media) send URLs/data URLs — there is no upload service in the contract.
- In mock mode, state lives in server memory and resets on restart; payments settle after ~3 s via a simulated webhook. The MSW world is typed against the generated contract but is a separate dataset from the API seed (names and numbers differ).
- Map tiles come from the community OpenFreeMap CDN.
- Public pages are ISR: a production build prerenders them from `API_URL` when reachable (sections degrade to empty and fill in on the next revalidation when it is not). `/agents` and `/neighborhoods` accept either a bare array or a `{ data }` envelope, since the contract leaves that open.

Photography: royalty-free images from [Unsplash](https://unsplash.com) contributors, hotlinked from `images.unsplash.com`.

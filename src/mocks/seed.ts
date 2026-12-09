/**
 * Deterministic demo world mirroring the API contract seed
 * (Aurum Estates brokerage + Aurum Residential property management).
 * Used by MSW in tests and in `NEXT_PUBLIC_API_MOCKING=true` dev mode.
 */
import type {
  ActivityItem,
  AgentProfile,
  AgentPublic,
  CommissionPosting,
  Deal,
  Lead,
  LeadSource,
  LeadStage,
  Lease,
  LedgerAccount,
  LedgerEntry,
  Listing,
  ListingStatus,
  ListingSummary,
  MaintenanceRequest,
  ManagedProperty,
  Notification,
  Offer,
  PrivateAccessRequest,
  PropertyType,
  RentInvoice,
  SavedSearch,
  ShowingRequest,
  User,
  WebhookDelivery,
  WebhookEndpoint,
} from "@/lib/api/types";

// ------------------------------------------------------------------ helpers
let counter = 0;
export const uid = (prefix = 0) => {
  counter += 1;
  const n = (prefix * 100000 + counter).toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${n}`;
};

/** Mulberry32 — tiny seeded PRNG so the demo world is identical on every boot. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(2026);
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)] as T;

export const NOW = new Date("2026-12-02T15:00:00.000Z");
const day = 86_400_000;
export const daysFromNow = (d: number, hour = 15) => {
  const t = new Date(NOW.getTime() + d * day);
  t.setUTCHours(hour, 0, 0, 0);
  return t.toISOString();
};
const dateOnly = (iso: string) => iso.slice(0, 10);

export const img = (id: string, w = 1600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

const EXTERIORS = [
  "1613490493576-7fde63acd811",
  "1600596542815-ffad4c1539a9",
  "1600585154340-be6161a56a0c",
  "1512917774080-9991f1c4c750",
  "1580587771525-78b9dba3b914",
  "1605276374104-dee2a0ed3cd6",
  "1599809275671-b5942cabc7a2",
  "1613977257363-707ba9348227",
  "1564013799919-ab600027ffc6",
  "1600047509807-ba8f99d2cdde",
  "1600566753086-00f18fb6b3ea",
  "1628744448840-55bdb2497bd4",
  "1570129477492-45c003edd2be",
  "1568605114967-8130f3a36994",
  "1576941089067-2de3c901e126",
  "1523217582562-09d0def993a6",
  "1494526585095-c41746248156",
  "1600596542815-ffad4c1539a9",
  "1416331108676-a22ccb276e35",
  "1505843513577-22bb7d21e455",
] as const;
const INTERIORS = [
  "1600607687939-ce8a6c25118c",
  "1600566753190-17f0baa2a6c3",
  "1600210492486-724fe5c67fb0",
  "1600573472550-8090b5e0745e",
  "1502672260266-1c1ef2d93688",
  "1493809842364-78817add7ffb",
  "1484154218962-a197022b5858",
  "1556911220-bff31c812dba",
  "1616594039964-ae9021a400a0",
  "1617806118233-18e1de247200",
  "1618221195710-dd6b41faaea6",
  "1600585154526-990dced4db0d",
  "1600566752355-35792bedcfea",
  "1600607688969-a5bfcd646154",
  "1600563438938-a9a27216b4f5",
  "1613545325278-f24b0cae1224",
  "1600566753376-12c8ab7fb75b",
  "1615874959474-d609969a20ed",
  "1616137466211-f939a420be84",
  "1584622650111-993a426fbf0a",
] as const;
const CITY_INTERIORS = ["1515263487990-61b07816b324", "1536376072261-38c75010e6c9", "1522708323590-d24dbb6b0267", "1560448204-e02f11c3d0e2"] as const;
const ALPINE = ["1482192505345-5655af888cc4", "1518780664697-55e3ad937233", "1449844908441-8829872d2607"] as const;

export const NEIGHBORHOOD_COVERS: Record<string, string> = {
  "Beverly Hills": img("1613490493576-7fde63acd811", 1200),
  "Bel Air": img("1605276374104-dee2a0ed3cd6", 1200),
  Malibu: img("1506953823976-52e1fdc0149a", 1200),
  "Star Island": img("1506966953602-c20cc11f75e3", 1200),
  "Coral Gables": img("1533106497176-45ae19e68ba2", 1200),
  Tribeca: img("1496442226666-8d4d0e62e6e9", 1200),
  "Upper East Side": img("1534430480872-3498386e7856", 1200),
  Aspen: img("1551524559-8af4e6624178", 1200),
};

// ------------------------------------------------------------------ orgs & users
export const BROKERAGE = { id: uid(1), name: "Aurum Estates", type: "BROKERAGE" as const, logo_url: null };
export const PM_ORG = { id: uid(1), name: "Aurum Residential", type: "PROPERTY_MANAGEMENT" as const, logo_url: null };

const created = daysFromNow(-420);

function agentProfile(
  user_id: string,
  slug: string,
  name: string,
  email: string,
  phone: string,
  title: string,
  bio: string,
  photo: string,
  extra: Partial<AgentProfile>,
): AgentPublic {
  return {
    user_id,
    slug,
    name,
    email,
    phone,
    organization: BROKERAGE,
    active_listings_count: 0,
    title,
    bio,
    license_number: `DRE #0${Math.floor(1_900_000 + rand() * 90_000)}`,
    languages: ["English"],
    specialties: [],
    sales_volume_cents: 0,
    deals_closed: 0,
    rating: 4.9,
    photo_url: img(photo, 800),
    ...extra,
  };
}

const oliviaId = uid(2);
const marcusId = uid(2);
const sofiaId = uid(2);

export const AGENT_PROFILES: AgentPublic[] = [
  agentProfile(
    oliviaId,
    "olivia-laurent",
    "Olivia Laurent",
    "olivia@aurum.dev",
    "+1 (310) 555-0142",
    "Senior Partner · Beverly Hills & Malibu",
    "Olivia has represented some of the most significant estates in Los Angeles for fifteen years. A former architecture journalist, she pairs an editor's eye with discreet, data-driven negotiation — and has closed over $1.2B in residential sales across Beverly Hills, Bel Air and Malibu.",
    "1573496359142-b8d87734a5a2",
    {
      languages: ["English", "French"],
      specialties: ["Architectural estates", "Oceanfront", "Off-market"],
      sales_volume_cents: 1_240_000_000_00,
      deals_closed: 86,
      rating: 4.98,
    },
  ),
  agentProfile(
    marcusId,
    "marcus-reed",
    "Marcus Reed",
    "marcus@aurum.dev",
    "+1 (212) 555-0198",
    "Managing Director · New York",
    "Marcus leads Aurum's New York desk, advising founders, artists and family offices on Tribeca lofts and Upper East Side townhouses. Known for his command of new-development pricing and quiet, white-glove process.",
    "1560250097-0b93528c311a",
    {
      languages: ["English", "Spanish"],
      specialties: ["Penthouses", "New development", "Townhouses"],
      sales_volume_cents: 860_000_000_00,
      deals_closed: 64,
      rating: 4.95,
    },
  ),
  agentProfile(
    sofiaId,
    "sofia-alvarez",
    "Sofia Alvarez",
    "sofia@aurum.dev",
    "+1 (305) 555-0117",
    "Partner · Miami & Aspen",
    "Sofia splits her year between Miami's waterfront enclaves and Aspen's alpine estates — exactly like many of her clients. Fluent in four languages, she specializes in cross-border buyers and turnkey second homes.",
    "1580489944761-15a19d654956",
    {
      languages: ["English", "Spanish", "Portuguese", "Italian"],
      specialties: ["Waterfront", "Ski-in/ski-out", "International buyers"],
      sales_volume_cents: 710_000_000_00,
      deals_closed: 52,
      rating: 4.97,
    },
  ),
];
const [OLIVIA_P, MARCUS_P, SOFIA_P] = AGENT_PROFILES as [AgentPublic, AgentPublic, AgentPublic];

function staff(id: string, email: string, name: string, role: User["role"], org: User["organization"], avatar: string, phone: string, profile: AgentProfile | null): User {
  return { id, email, name, role, avatar_url: img(avatar, 400), phone, organization: org, agent_profile: profile, created_at: created };
}

export const USERS: User[] = [
  staff(uid(2), "client@aurum.dev", "Charlotte Hayes", "CLIENT", null, "1494790108377-be9c29b29330", "+1 (415) 555-0100", null),
  staff(uid(2), "tenant@aurum.dev", "Daniel Brooks", "CLIENT", null, "1500648767791-00dcc994a43e", "+1 (310) 555-0177", null),
  staff(oliviaId, "olivia@aurum.dev", "Olivia Laurent", "AGENT", BROKERAGE, "1573496359142-b8d87734a5a2", "+1 (310) 555-0142", OLIVIA_P),
  staff(marcusId, "marcus@aurum.dev", "Marcus Reed", "AGENT", BROKERAGE, "1560250097-0b93528c311a", "+1 (212) 555-0198", MARCUS_P),
  staff(sofiaId, "sofia@aurum.dev", "Sofia Alvarez", "AGENT", BROKERAGE, "1580489944761-15a19d654956", "+1 (305) 555-0117", SOFIA_P),
  staff(uid(2), "broker@aurum.dev", "Victoria Sterling", "BROKER_ADMIN", BROKERAGE, "1438761681033-6461ffad8d80", "+1 (310) 555-0101", null),
  staff(uid(2), "manager@aurum.dev", "James Whitmore", "PROPERTY_MANAGER", PM_ORG, "1472099645785-5658abf4ff4e", "+1 (310) 555-0155", null),
];
export const DEMO_PASSWORD = "Aurum!2026";
const userBy = (email: string) => USERS.find((u) => u.email === email) as User;
export const CLIENT = userBy("client@aurum.dev");
export const TENANT = userBy("tenant@aurum.dev");
export const OLIVIA = userBy("olivia@aurum.dev");
export const MARCUS = userBy("marcus@aurum.dev");
export const SOFIA = userBy("sofia@aurum.dev");
export const BROKER = userBy("broker@aurum.dev");
export const MANAGER = userBy("manager@aurum.dev");
export const summary = (u: User) => ({ id: u.id, name: u.name, email: u.email, avatar_url: u.avatar_url, phone: u.phone });

// ------------------------------------------------------------------ listings
interface Place {
  city: string;
  state: string;
  neighborhood: string;
  zip: string;
  lat: number;
  lng: number;
  agent: User;
  streets: string[];
  pool: readonly string[];
}
const PLACES: Record<string, Place> = {
  bh: { city: "Beverly Hills", state: "CA", neighborhood: "Beverly Hills", zip: "90210", lat: 34.0812, lng: -118.4086, agent: OLIVIA, streets: ["N Roxbury Dr", "Lexington Rd", "Benedict Canyon Dr", "Summit Dr", "Tower Rd", "N Alpine Dr"], pool: EXTERIORS },
  ba: { city: "Los Angeles", state: "CA", neighborhood: "Bel Air", zip: "90077", lat: 34.0905, lng: -118.4502, agent: OLIVIA, streets: ["Bel Air Rd", "Stone Canyon Rd", "St Cloud Rd", "Bellagio Rd"], pool: EXTERIORS },
  ma: { city: "Malibu", state: "CA", neighborhood: "Malibu", zip: "90265", lat: 34.0297, lng: -118.7745, agent: OLIVIA, streets: ["Carbon Beach Ter", "Pacific Coast Hwy", "Broad Beach Rd", "Malibu Colony Rd"], pool: EXTERIORS },
  si: { city: "Miami Beach", state: "FL", neighborhood: "Star Island", zip: "33139", lat: 25.7777, lng: -80.1497, agent: SOFIA, streets: ["Star Island Dr"], pool: EXTERIORS },
  cg: { city: "Coral Gables", state: "FL", neighborhood: "Coral Gables", zip: "33156", lat: 25.6962, lng: -80.2669, agent: SOFIA, streets: ["Old Cutler Rd", "Arvida Pkwy", "Casuarina Concourse", "Gables Estates Ln"], pool: EXTERIORS },
  tr: { city: "New York", state: "NY", neighborhood: "Tribeca", zip: "10013", lat: 40.7195, lng: -74.0089, agent: MARCUS, streets: ["Franklin St", "Harrison St", "Greenwich St", "Leonard St", "Laight St"], pool: CITY_INTERIORS },
  ue: { city: "New York", state: "NY", neighborhood: "Upper East Side", zip: "10021", lat: 40.7703, lng: -73.9625, agent: MARCUS, streets: ["E 70th St", "Park Ave", "Fifth Ave", "E 64th St", "E 72nd St"], pool: CITY_INTERIORS },
  as: { city: "Aspen", state: "CO", neighborhood: "Aspen", zip: "81611", lat: 39.1911, lng: -106.8175, agent: SOFIA, streets: ["Red Mountain Rd", "Starwood Dr", "W Hopkins Ave", "Buttermilk Rd"], pool: ALPINE },
};

const FEATURES = [
  "Infinity pool",
  "Wine cellar",
  "Home theater",
  "Smart home",
  "Elevator",
  "Gym",
  "Spa",
  "Guest house",
  "Ocean view",
  "Rooftop terrace",
  "Private beach",
  "Boat dock",
  "Tennis court",
  "Chef's kitchen",
  "Fireplace",
  "Ski-in/ski-out",
  "Doorman",
  "Private garden",
  "Gated",
  "Solar",
] as const;
export const ALL_FEATURES = [...FEATURES];
const AMENITIES = ["24/7 security", "Concierge", "Valet", "Staff quarters", "EV charging", "Generator", "Motor court", "Sauna", "Steam room", "Golf simulator"];
const VIEWS = ["Ocean", "City", "Canyon", "Mountain", "Bay", "Park", "Skyline", "Golf course"];

interface Spec {
  key: keyof typeof PLACES;
  title: string;
  headline: string;
  type: PropertyType;
  price: number; // dollars
  beds: number;
  baths: number;
  sqft: number;
  lot?: number;
  year: number;
  status?: ListingStatus;
  visibility?: "PRIVATE_EXCLUSIVE";
  kind?: "LEASE";
  features: string[];
  views: string[];
  soldMonthsAgo?: number;
  soldPct?: number;
}

const SPECS: Spec[] = [
  { key: "bh", title: "The Roxbury Residence", headline: "A Paul Williams-inspired estate reimagined for modern grandeur", type: "ESTATE", price: 38_500_000, beds: 7, baths: 10, sqft: 14200, lot: 43000, year: 2021, features: ["Infinity pool", "Wine cellar", "Home theater", "Guest house", "Gated", "Smart home"], views: ["City", "Canyon"] },
  { key: "ba", title: "Stone Canyon Modern", headline: "Floating glass pavilions above a private canyon", type: "ESTATE", price: 52_000_000, beds: 8, baths: 12, sqft: 21000, lot: 87000, year: 2023, features: ["Infinity pool", "Spa", "Gym", "Home theater", "Elevator", "Tennis court", "Gated"], views: ["City", "Ocean", "Canyon"] },
  { key: "ma", title: "Carbon Beach House", headline: "Ninety feet of private sand on Billionaire's Beach", type: "SINGLE_FAMILY", price: 34_900_000, beds: 5, baths: 7, sqft: 7400, lot: 9800, year: 2019, features: ["Private beach", "Ocean view", "Chef's kitchen", "Rooftop terrace", "Smart home"], views: ["Ocean"] },
  { key: "si", title: "Star Island Waterfront", headline: "A Mediterranean villa with 200 feet on Biscayne Bay", type: "VILLA", price: 46_000_000, beds: 9, baths: 11, sqft: 18200, lot: 41000, year: 2018, features: ["Boat dock", "Infinity pool", "Gated", "Spa", "Guest house", "Wine cellar"], views: ["Bay", "Skyline"] },
  { key: "tr", title: "Franklin Street Penthouse", headline: "A triplex sky loft with 4,000 sq ft of terraces", type: "PENTHOUSE", price: 24_750_000, beds: 5, baths: 6, sqft: 7100, year: 2022, features: ["Rooftop terrace", "Elevator", "Doorman", "Gym", "Chef's kitchen", "Fireplace"], views: ["Skyline", "City"] },
  { key: "ue", title: "The East 70th Townhouse", headline: "A Beaux-Arts limestone townhouse, meticulously restored", type: "TOWNHOUSE", price: 29_500_000, beds: 6, baths: 8, sqft: 11000, lot: 2500, year: 1910, features: ["Elevator", "Private garden", "Wine cellar", "Fireplace", "Gym"], views: ["Park"] },
  { key: "as", title: "Red Mountain Lodge", headline: "Timber, stone and glass framing the Elk Range", type: "ESTATE", price: 41_000_000, beds: 7, baths: 9, sqft: 13500, lot: 130000, year: 2020, features: ["Ski-in/ski-out", "Spa", "Fireplace", "Wine cellar", "Home theater", "Guest house"], views: ["Mountain"] },
  { key: "cg", title: "Gables Estates Retreat", headline: "Tropical modernism on a deep-water lagoon", type: "VILLA", price: 18_900_000, beds: 6, baths: 8, sqft: 9800, lot: 52000, year: 2017, features: ["Boat dock", "Infinity pool", "Tennis court", "Gated", "Private garden"], views: ["Bay", "Golf course"] },
  { key: "bh", title: "Lexington Road Classic", headline: "A gated Georgian estate on the Flats' most coveted block", type: "SINGLE_FAMILY", price: 19_995_000, beds: 6, baths: 8, sqft: 10200, lot: 32000, year: 2004, features: ["Infinity pool", "Tennis court", "Gated", "Wine cellar"], views: ["Canyon"] },
  { key: "ma", title: "Point Dume Bluff", headline: "Whitewater views from a cliffside modern", type: "SINGLE_FAMILY", price: 16_500_000, beds: 5, baths: 6, sqft: 6200, lot: 44000, year: 2016, features: ["Ocean view", "Infinity pool", "Solar", "Smart home"], views: ["Ocean"] },
  { key: "tr", title: "Harrison Street Loft", headline: "A cast-iron landmark with soaring 14-foot ceilings", type: "CONDO", price: 8_950_000, beds: 4, baths: 4, sqft: 4300, year: 1891, features: ["Doorman", "Elevator", "Chef's kitchen", "Fireplace"], views: ["City"] },
  { key: "ue", title: "Fifth Avenue Classic Seven", headline: "Central Park views from a white-glove co-op", type: "CONDO", price: 12_400_000, beds: 4, baths: 5, sqft: 4100, year: 1927, features: ["Doorman", "Gym", "Fireplace"], views: ["Park", "City"] },
  { key: "si", title: "Bayfront Modern on Star Island", headline: "Dramatic cantilevers and a 120-foot yacht dock", type: "SINGLE_FAMILY", price: 32_000_000, beds: 7, baths: 9, sqft: 12800, lot: 32000, year: 2024, features: ["Boat dock", "Infinity pool", "Smart home", "Elevator", "Gated"], views: ["Bay", "Skyline"] },
  { key: "as", title: "Starwood Chalet", headline: "Private ridge-top compound minutes from town", type: "ESTATE", price: 27_500_000, beds: 6, baths: 8, sqft: 11800, lot: 220000, year: 2015, features: ["Fireplace", "Spa", "Gym", "Guest house", "Gated"], views: ["Mountain"] },
  { key: "ba", title: "Bellagio Road Villa", headline: "A Tuscan villa set among olive groves and fountains", type: "VILLA", price: 23_800_000, beds: 7, baths: 9, sqft: 12500, lot: 61000, year: 2008, features: ["Tennis court", "Infinity pool", "Wine cellar", "Guest house"], views: ["Canyon", "Golf course"] },
  { key: "cg", title: "Old Cutler Hammock Estate", headline: "Two acres of hardwood hammock behind gates", type: "ESTATE", price: 12_750_000, beds: 6, baths: 7, sqft: 8900, lot: 87000, year: 2012, features: ["Gated", "Infinity pool", "Tennis court", "Private garden"], views: ["Golf course"] },
  // private exclusives
  { key: "bh", title: "Private Exclusive · Trousdale Estates", headline: "An unpublished mid-century icon with jetliner views", type: "ESTATE", price: 58_000_000, beds: 6, baths: 9, sqft: 12400, lot: 52000, year: 1962, visibility: "PRIVATE_EXCLUSIVE", features: ["Infinity pool", "Gated", "Home theater", "Gym"], views: ["City", "Ocean"] },
  { key: "ma", title: "Private Exclusive · Malibu Colony", headline: "Rarely offered beachfront compound behind the Colony gate", type: "SINGLE_FAMILY", price: 44_000_000, beds: 6, baths: 7, sqft: 8300, lot: 15000, year: 2020, visibility: "PRIVATE_EXCLUSIVE", features: ["Private beach", "Ocean view", "Gated", "Spa"], views: ["Ocean"] },
  { key: "tr", title: "Private Exclusive · Laight Street Penthouse", headline: "Full-floor penthouse with a private rooftop pool", type: "PENTHOUSE", price: 31_000_000, beds: 5, baths: 6, sqft: 8200, year: 2021, visibility: "PRIVATE_EXCLUSIVE", features: ["Rooftop terrace", "Elevator", "Doorman", "Infinity pool"], views: ["Skyline"] },
  // coming soon / under contract
  { key: "ue", title: "Park Avenue Duplex", headline: "Pre-war proportions, contemporary interiors", type: "CONDO", price: 15_800_000, beds: 5, baths: 5, sqft: 5600, year: 1929, status: "COMING_SOON", features: ["Doorman", "Fireplace", "Gym"], views: ["City"] },
  { key: "ma", title: "Broad Beach Pavilion", headline: "Glass and teak dune house with sunset decks", type: "SINGLE_FAMILY", price: 21_000_000, beds: 4, baths: 5, sqft: 5400, lot: 12000, year: 2022, status: "UNDER_CONTRACT", features: ["Private beach", "Ocean view", "Solar"], views: ["Ocean"] },
  { key: "as", title: "West End Victorian", headline: "Walk to the gondola from a restored 1890s gem", type: "SINGLE_FAMILY", price: 9_750_000, beds: 4, baths: 5, sqft: 4200, lot: 6000, year: 1893, status: "COMING_SOON", features: ["Fireplace", "Private garden"], views: ["Mountain"] },
  // lease
  { key: "bh", title: "Summit Drive Lease Estate", headline: "Fully furnished seasonal lease with staff quarters", type: "ESTATE", price: 125_000, beds: 6, baths: 8, sqft: 9400, lot: 38000, year: 2014, kind: "LEASE", features: ["Infinity pool", "Gated", "Gym", "Spa"], views: ["City"] },
  { key: "si", title: "Biscayne Bay Lease Villa", headline: "Winter season on the water, with a 90-foot dock", type: "VILLA", price: 95_000, beds: 6, baths: 7, sqft: 8600, lot: 30000, year: 2016, kind: "LEASE", features: ["Boat dock", "Infinity pool", "Gated"], views: ["Bay"] },
];

// sold comparables (last 24 months)
const SOLD: Spec[] = [
  ["bh", "N Alpine Dr Estate", 26_000_000, 7, 9, 11800, 7, 0.96],
  ["bh", "Tower Road Modern", 31_500_000, 6, 8, 12400, 11, 0.94],
  ["bh", "Benedict Canyon Retreat", 14_200_000, 5, 6, 7600, 15, 0.97],
  ["ba", "St Cloud Road Estate", 39_000_000, 8, 11, 17500, 5, 0.93],
  ["ma", "Carbon Beach Modern", 29_800_000, 5, 6, 6800, 9, 0.95],
  ["ma", "Malibu Road Beach House", 18_400_000, 4, 5, 5200, 18, 0.97],
  ["si", "Star Island Classic", 38_000_000, 8, 10, 15200, 13, 0.92],
  ["tr", "Greenwich Street Penthouse", 19_900_000, 4, 5, 6100, 6, 0.96],
  ["tr", "Leonard Street Loft", 7_400_000, 3, 3, 3600, 20, 0.98],
  ["ue", "East 64th Townhouse", 24_000_000, 6, 7, 9800, 10, 0.95],
  ["as", "Buttermilk Ranch", 33_000_000, 7, 8, 12000, 8, 0.94],
  ["cg", "Arvida Parkway Waterfront", 15_600_000, 6, 7, 8400, 14, 0.96],
].map(([key, title, price, beds, baths, sqft, months, pct]) => ({
  key: key as keyof typeof PLACES,
  title: title as string,
  headline: "Recently sold by Aurum Estates",
  type: "SINGLE_FAMILY" as PropertyType,
  price: price as number,
  beds: beds as number,
  baths: baths as number,
  sqft: sqft as number,
  year: 2010,
  status: "SOLD" as ListingStatus,
  features: [pick(FEATURES), pick(FEATURES)],
  views: [pick(VIEWS)],
  soldMonthsAgo: months as number,
  soldPct: pct as number,
}));

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/private exclusive · /g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const describe = (s: Spec, p: Place) =>
  [
    `${s.headline}. Set in ${p.neighborhood}, this ${s.beds}-bedroom ${s.type.toLowerCase().replace("_", " ")} offers ${s.sqft.toLocaleString("en-US")} square feet of meticulously considered living space${s.lot ? ` on a ${(s.lot / 43560).toFixed(2)}-acre parcel` : ""}.`,
    `The residence unfolds through gallery-scaled entertaining rooms, walls of glass that dissolve into landscaped terraces, and a primary suite conceived as a private retreat with dual dressing rooms and a spa bath in book-matched marble.`,
    `Highlights include ${s.features.slice(0, 4).join(", ").toLowerCase()}, plus ${s.views.join(" and ").toLowerCase()} views that change with the light. Offered by ${p.agent.name} of Aurum Estates.`,
  ].join("\n\n");

function buildListing(s: Spec, i: number): Listing {
  const p = PLACES[s.key] as Place;
  const id = uid(3);
  const jitter = () => (rand() - 0.5) * 0.028;
  const lat = +(p.lat + jitter()).toFixed(5);
  const lng = +(p.lng + jitter()).toFixed(5);
  const priceCents = s.price * 100;
  const status: ListingStatus = s.status ?? "ACTIVE";
  const ext = p.pool === EXTERIORS ? p.pool[i % p.pool.length] : p.pool[i % p.pool.length];
  const gallery = [ext, ...Array.from({ length: 6 }, (_, k) => INTERIORS[(i * 3 + k) % INTERIORS.length])] as string[];
  if (p.pool !== EXTERIORS && p.pool !== ALPINE) gallery.splice(1, 0, EXTERIORS[(i + 5) % EXTERIORS.length] as string);
  const listedDays = 8 + Math.floor(rand() * 120);
  const soldAt = s.soldMonthsAgo ? daysFromNow(-s.soldMonthsAgo * 30) : null;
  const agent = p.agent;
  const profile = agent.agent_profile as AgentProfile;
  const openHouses =
    status === "ACTIVE" && i % 2 === 0
      ? [
          { id: uid(3), starts_at: daysFromNow(3 + (i % 5), 19), ends_at: daysFromNow(3 + (i % 5), 21), private: false },
          { id: uid(3), starts_at: daysFromNow(10 + (i % 4), 18), ends_at: daysFromNow(10 + (i % 4), 20), private: true },
        ]
      : [];
  return {
    id,
    slug: slugify(`${s.title} ${p.neighborhood}`).replace(/-(\w+)-\1$/, "-$1"),
    status,
    kind: s.kind ?? "SALE",
    visibility: s.visibility ?? "PUBLIC",
    title: s.title,
    headline: s.headline,
    description: describe(s, p),
    price_cents: priceCents,
    currency: "USD",
    price_per_sqft_cents: Math.round(priceCents / s.sqft),
    property_type: s.type,
    beds: s.beds,
    baths: s.baths,
    half_baths: s.beds > 5 ? 2 : 1,
    interior_sqft: s.sqft,
    lot_sqft: s.lot ?? null,
    year_built: s.year,
    parking: Math.min(12, Math.max(2, Math.round(s.beds * 1.4))),
    address: {
      line1: `${100 + Math.floor(rand() * 1800)} ${pick(p.streets)}`,
      city: p.city,
      state: p.state,
      zip: p.zip,
      country: "US",
      neighborhood: p.neighborhood,
    },
    location: { lat, lng },
    features: s.features,
    amenities: [pick(AMENITIES), pick(AMENITIES), pick(AMENITIES)].filter((v, k, a) => a.indexOf(v) === k),
    views: s.views,
    media: [
      ...gallery.map((photo, k) => ({
        id: uid(3),
        kind: "PHOTO" as const,
        url: img(photo),
        caption: k === 0 ? "Exterior" : ["Great room", "Kitchen", "Primary suite", "Living", "Bath", "Lounge", "Terrace"][k - 1] ?? null,
        position: k,
      })),
      { id: uid(3), kind: "TOUR_3D" as const, url: "https://my.matterport.com/show/?m=SxQL3iGyoDo", caption: "3D tour", position: 99 },
    ],
    hoa_cents_monthly: s.type === "CONDO" || s.type === "PENTHOUSE" ? Math.round(priceCents * 0.00045) : null,
    tax_cents_yearly: Math.round(priceCents * 0.0118),
    days_on_market: status === "COMING_SOON" ? 0 : listedDays,
    agent: { id: agent.id, name: agent.name, slug: profile.slug, photo_url: profile.photo_url, phone: agent.phone, email: agent.email },
    organization: { id: BROKERAGE.id, name: BROKERAGE.name, logo_url: null },
    open_houses: openHouses,
    stats: { views: 400 + Math.floor(rand() * 4800), saves: 20 + Math.floor(rand() * 240), showings: Math.floor(rand() * 18) },
    is_favorite: false,
    mls_id: `AUR-${10_000 + i}`,
    teaser: false,
    private_access: null,
    created_at: daysFromNow(-listedDays - 5),
    updated_at: daysFromNow(-Math.floor(rand() * 5)),
    listed_at: status === "COMING_SOON" ? null : daysFromNow(-listedDays),
    sold_at: soldAt,
    sold_price_cents: s.soldPct ? Math.round((priceCents * s.soldPct) / 100_000) * 100_000 : null,
  };
}

export const LISTINGS: Listing[] = [...SPECS, ...SOLD].map(buildListing);
// a drafted listing for the agent wizard demo
LISTINGS.push({
  ...buildListing(
    { key: "bh", title: "Tower Road Contemporary", headline: "New construction with a 75-foot infinity edge", type: "SINGLE_FAMILY", price: 22_500_000, beds: 6, baths: 8, sqft: 9600, lot: 41000, year: 2026, status: "DRAFT", features: ["Infinity pool", "Smart home", "Gym"], views: ["City"] },
    77,
  ),
});

export const listingSummary = (l: Listing): ListingSummary => ({
  id: l.id,
  slug: l.slug,
  title: l.title,
  status: l.status,
  property_type: l.property_type,
  price_cents: l.price_cents,
  beds: l.beds,
  baths: l.baths,
  interior_sqft: l.interior_sqft,
  address: l.address,
  location: l.location,
  cover_url: l.media[0]?.url ?? null,
});
const L = (title: string) => LISTINGS.find((l) => l.title === title) as Listing;

// ------------------------------------------------------------------ client world
export const FAVORITES: Record<string, Set<string>> = {
  [CLIENT.id]: new Set([L("Carbon Beach House").id, L("Stone Canyon Modern").id, L("Franklin Street Penthouse").id, L("Red Mountain Lodge").id]),
  [TENANT.id]: new Set(),
};

export const SAVED_SEARCHES: (SavedSearch & { user_id: string })[] = [
  { id: uid(4), user_id: CLIENT.id, name: "Malibu oceanfront", filters: { neighborhood: "Malibu", min_beds: 4, features: ["Ocean view"] }, alert_frequency: "INSTANT", last_alerted_at: daysFromNow(-2), new_matches: 2, created_at: daysFromNow(-40) },
  { id: uid(4), user_id: CLIENT.id, name: "Tribeca penthouses under $30M", filters: { neighborhood: "Tribeca", property_type: ["PENTHOUSE"], max_price: 30_000_000_00 }, alert_frequency: "DAILY", last_alerted_at: null, new_matches: 0, created_at: daysFromNow(-22) },
];

const slot = (d: number, h: number) => ({ starts_at: daysFromNow(d, h), ends_at: daysFromNow(d, h + 1) });
const mkShowing = (l: Listing, client: User, status: ShowingRequest["status"], slots: ReturnType<typeof slot>[], confirmed: number | null, kind: ShowingRequest["kind"] = "IN_PERSON", notes: string | null = null, feedback: ShowingRequest["feedback"] = null): ShowingRequest => ({
  id: uid(5),
  listing: listingSummary(l),
  client: summary(client),
  agent: { id: l.agent.id, name: l.agent.name, avatar_url: l.agent.photo_url, email: l.agent.email, phone: l.agent.phone },
  status,
  requested_slots: slots,
  confirmed_slot: confirmed === null ? null : (slots[confirmed] ?? null),
  kind,
  notes,
  feedback,
  decline_reason: null,
  created_at: daysFromNow(-3),
});

const extraClients = [
  { id: uid(2), name: "Henry Caldwell", email: "henry.caldwell@example.com", avatar_url: img("1507003211169-0a1dd7228f2d", 200), phone: null },
  { id: uid(2), name: "Isabella Moreau", email: "isabella.moreau@example.com", avatar_url: img("1544005313-94ddf0286df2", 200), phone: null },
];
const asUser = (s: { id: string; name: string; email: string; avatar_url: string | null }) => ({ ...s, role: "CLIENT", phone: null, organization: null, agent_profile: null, created_at: created }) as User;

export const SHOWINGS: ShowingRequest[] = [
  mkShowing(L("Carbon Beach House"), CLIENT, "CONFIRMED", [slot(2, 18), slot(3, 17)], 0, "IN_PERSON", "We'd love to see the beach access and the primary suite."),
  mkShowing(L("Stone Canyon Modern"), CLIENT, "REQUESTED", [slot(4, 17), slot(5, 19), slot(6, 16)], null, "IN_PERSON", "Flexible on time — please include the guest house."),
  mkShowing(L("Franklin Street Penthouse"), CLIENT, "COMPLETED", [slot(-6, 16)], 0, "VIDEO", null, { rating: 5, comment: "Breathtaking terraces. Considering an offer." }),
  mkShowing(L("The Roxbury Residence"), asUser(extraClients[0]!), "REQUESTED", [slot(1, 18), slot(2, 20)], null, "IN_PERSON", "Pre-approved, relocating from London."),
  mkShowing(L("Point Dume Bluff"), asUser(extraClients[1]!), "CONFIRMED", [slot(1, 21)], 0, "IN_PERSON"),
  mkShowing(L("Lexington Road Classic"), asUser(extraClients[0]!), "RESCHEDULED", [slot(5, 18), slot(6, 18)], null),
  mkShowing(L("Bellagio Road Villa"), asUser(extraClients[1]!), "CONFIRMED", [slot(0, 22)], 0, "VIDEO"),
];

const pe = LISTINGS.filter((l) => l.visibility === "PRIVATE_EXCLUSIVE");
export const PRIVATE_ACCESS: (PrivateAccessRequest & { listing_id: string; client_id: string })[] = [
  { id: uid(6), listing_id: pe[1]!.id, client_id: CLIENT.id, status: "APPROVED", nda_signed: true, agent_approved: true, listing: listingSummary(pe[1]!), client: summary(CLIENT), message: "Long-time Malibu renter, ready to buy.", created_at: daysFromNow(-12) },
  { id: uid(6), listing_id: pe[0]!.id, client_id: extraClients[0]!.id, status: "PENDING", nda_signed: true, agent_approved: false, listing: listingSummary(pe[0]!), client: extraClients[0]!, message: "Family office purchase; can share proof of funds.", created_at: daysFromNow(-1) },
  { id: uid(6), listing_id: pe[0]!.id, client_id: extraClients[1]!.id, status: "PENDING", nda_signed: false, agent_approved: false, listing: listingSummary(pe[0]!), client: extraClients[1]!, message: "Interested in mid-century architecture.", created_at: daysFromNow(-2) },
];

const terms = (amount: number, earnest: number, financing: "CASH" | "MORTGAGE", dp: number, cont: Offer["current"]["contingencies"], closeIn: number) => ({
  amount_cents: amount * 100,
  earnest_money_cents: earnest * 100,
  financing,
  down_payment_pct: dp,
  contingencies: cont,
  closing_date: dateOnly(daysFromNow(closeIn)),
});
const agentSummary = (u: User) => ({ id: u.id, name: u.name, email: u.email, avatar_url: u.avatar_url, phone: u.phone });

export const OFFERS: Offer[] = [
  (() => {
    const l = L("Franklin Street Penthouse");
    const t1 = terms(22_500_000, 675_000, "MORTGAGE", 40, ["INSPECTION", "APPRAISAL", "FINANCING"], 45);
    const t2 = terms(24_100_000, 723_000, "MORTGAGE", 40, ["INSPECTION", "APPRAISAL"], 40);
    const t3 = terms(23_400_000, 702_000, "MORTGAGE", 45, ["INSPECTION", "APPRAISAL"], 40);
    return {
      id: uid(7),
      listing: listingSummary(l),
      buyer: summary(CLIENT),
      agent: agentSummary(MARCUS),
      status: "COUNTERED" as const,
      current: t3,
      history: [
        { version: 1, by: "BUYER" as const, terms: t1, message: "We love the home. Our offer reflects recent comps on Greenwich Street.", created_at: daysFromNow(-4, 14) },
        { version: 2, by: "AGENT" as const, terms: t2, message: "The sellers appreciate the offer. They can move on price if the financing contingency is removed.", created_at: daysFromNow(-3, 16) },
        { version: 3, by: "BUYER" as const, terms: t3, message: "Financing contingency removed and we increased the down payment to 45%.", created_at: daysFromNow(-2, 11) },
      ],
      expires_at: daysFromNow(2, 23),
      created_at: daysFromNow(-4, 14),
      awaiting: "AGENT" as const,
      deal_id: null,
    };
  })(),
  (() => {
    const l = L("The Roxbury Residence");
    const t = terms(36_000_000, 1_080_000, "CASH", 100, ["INSPECTION"], 30);
    return {
      id: uid(7),
      listing: listingSummary(l),
      buyer: extraClients[0]!,
      agent: agentSummary(OLIVIA),
      status: "SUBMITTED" as const,
      current: t,
      history: [{ version: 1, by: "BUYER" as const, terms: t, message: "All-cash, 30-day close. Flexible on leaseback.", created_at: daysFromNow(-1, 10) }],
      expires_at: daysFromNow(3, 23),
      created_at: daysFromNow(-1, 10),
      awaiting: "AGENT" as const,
      deal_id: null,
    };
  })(),
  (() => {
    const l = L("Point Dume Bluff");
    const t = terms(15_400_000, 462_000, "MORTGAGE", 30, ["INSPECTION", "APPRAISAL", "FINANCING"], 50);
    return {
      id: uid(7),
      listing: listingSummary(l),
      buyer: extraClients[1]!,
      agent: agentSummary(OLIVIA),
      status: "SUBMITTED" as const,
      current: t,
      history: [{ version: 1, by: "BUYER" as const, terms: t, message: "Our family has summered in Malibu for years.", created_at: daysFromNow(-2, 9) }],
      expires_at: daysFromNow(1, 23),
      created_at: daysFromNow(-2, 9),
      awaiting: "AGENT" as const,
      deal_id: null,
    };
  })(),
];

const ms = (key: Deal["milestones"][number]["key"], status: Deal["milestones"][number]["status"], due: number, done: number | null = null) => ({
  key,
  status,
  due_at: daysFromNow(due),
  completed_at: done === null ? null : daysFromNow(done),
});

export const DEALS: Deal[] = [
  (() => {
    const l = L("Broad Beach Pavilion");
    const price = 20_400_000_00;
    const total = Math.round(price * 0.025);
    return {
      id: uid(8),
      listing: listingSummary(l),
      offer_id: uid(7),
      buyer: summary(CLIENT),
      agent: agentSummary(OLIVIA),
      status: "IN_ESCROW" as const,
      price_cents: price,
      earnest_money: { amount_cents: 612_000_00, status: "PENDING" as const, payment_intent_client_secret: null },
      milestones: [
        ms("EARNEST_MONEY", "PENDING", 1),
        ms("INSPECTION", "DONE", -2, -3),
        ms("APPRAISAL", "PENDING", 6),
        ms("FINANCING", "WAIVED", 10),
        ms("TITLE", "PENDING", 14),
        ms("FINAL_WALKTHROUGH", "PENDING", 26),
        ms("CLOSING", "PENDING", 28),
      ],
      documents: [
        { id: uid(8), name: "Residential Purchase Agreement", kind: "PURCHASE_AGREEMENT", url: "#", signed: true, signed_at: daysFromNow(-6) },
        { id: uid(8), name: "Seller Disclosures (TDS)", kind: "DISCLOSURE", url: "#", signed: false, signed_at: null },
        { id: uid(8), name: "Escrow Instructions", kind: "ESCROW", url: "#", signed: false, signed_at: null },
        { id: uid(8), name: "Home Inspection Report", kind: "INSPECTION", url: "#", signed: true, signed_at: daysFromNow(-3) },
      ],
      commission: {
        total_cents: total,
        rate_bps: 250,
        splits: [
          { party: "AGENT" as const, party_id: OLIVIA.id, amount_cents: Math.round(total * 0.7) },
          { party: "BROKERAGE" as const, party_id: BROKERAGE.id, amount_cents: Math.round(total * 0.3) },
        ],
      },
      closed_at: null,
      created_at: daysFromNow(-7),
    };
  })(),
  (() => {
    const l = L("Harrison Street Loft");
    const price = 8_700_000_00;
    const total = Math.round(price * 0.03);
    return {
      id: uid(8),
      listing: listingSummary(l),
      offer_id: uid(7),
      buyer: extraClients[1]!,
      agent: agentSummary(MARCUS),
      status: "CLEAR_TO_CLOSE" as const,
      price_cents: price,
      earnest_money: { amount_cents: 870_000_00, status: "HELD" as const, payment_intent_client_secret: null },
      milestones: [
        ms("EARNEST_MONEY", "DONE", -20, -21),
        ms("INSPECTION", "DONE", -14, -15),
        ms("APPRAISAL", "DONE", -8, -9),
        ms("FINANCING", "DONE", -4, -4),
        ms("TITLE", "DONE", -2, -2),
        ms("FINAL_WALKTHROUGH", "PENDING", 2),
        ms("CLOSING", "PENDING", 4),
      ],
      documents: [{ id: uid(8), name: "Contract of Sale", kind: "PURCHASE_AGREEMENT", url: "#", signed: true, signed_at: daysFromNow(-22) }],
      commission: {
        total_cents: total,
        rate_bps: 300,
        splits: [
          { party: "AGENT" as const, party_id: MARCUS.id, amount_cents: Math.round(total * 0.65) },
          { party: "BROKERAGE" as const, party_id: BROKERAGE.id, amount_cents: Math.round(total * 0.35) },
        ],
      },
      closed_at: null,
      created_at: daysFromNow(-25),
    };
  })(),
];

// ------------------------------------------------------------------ CRM
const LEAD_NAMES = [
  ["Henry Caldwell", "INQUIRY", "TOURING", 30, 45, 92],
  ["Isabella Moreau", "PRIVATE_ACCESS", "QUALIFIED", 35, 60, 88],
  ["Charlotte Hayes", "SHOWING", "OFFER", 20, 35, 95],
  ["Alexander Wu", "REFERRAL", "NEW", 15, 25, 64],
  ["Grace Pemberton", "OPEN_HOUSE", "CONTACTED", 10, 18, 58],
  ["Leonardo Bianchi", "INQUIRY", "NEW", 40, 60, 71],
  ["Amara Okafor", "MANUAL", "QUALIFIED", 18, 28, 77],
  ["Theodore Vance", "INQUIRY", "CONTACTED", 8, 14, 49],
  ["Sienna Hart", "OPEN_HOUSE", "TOURING", 22, 32, 81],
  ["Julian Ashford", "REFERRAL", "UNDER_CONTRACT", 19, 22, 97],
  ["Natalia Petrova", "INQUIRY", "CLOSED_WON", 12, 16, 100],
  ["Oliver Grant", "SHOWING", "CLOSED_LOST", 9, 12, 30],
  ["Mei Tanaka", "PRIVATE_ACCESS", "NEW", 45, 70, 83],
  ["Rafael Castillo", "OPEN_HOUSE", "QUALIFIED", 14, 20, 66],
] as const;

export const LEADS: Lead[] = LEAD_NAMES.map(([name, source, stage, min, max, score], i) => {
  const agent = i % 3 === 2 ? MARCUS : OLIVIA;
  const interested = LISTINGS.filter((l) => l.agent.id === agent.id && l.status === "ACTIVE").slice(i % 3, (i % 3) + 2);
  return {
    id: uid(9),
    agent_id: agent.id,
    client: name === "Charlotte Hayes" ? summary(CLIENT) : null,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    phone: `+1 (310) 555-${(1200 + i * 37).toString().slice(0, 4)}`,
    source: source as LeadSource,
    stage: stage as LeadStage,
    budget_min_cents: min * 1_000_000_00,
    budget_max_cents: max * 1_000_000_00,
    interested_listing_ids: interested.map((l) => l.id),
    score,
    notes: [
      { id: uid(9), body: `Intro call — looking for ${pick(["privacy and views", "a turnkey second home", "walkability", "room for staff", "a gallery-ready home"])}.`, created_at: daysFromNow(-10 + (i % 5)) },
      ...(i % 2 === 0 ? [{ id: uid(9), body: "Sent curated shortlist; follow up after the weekend.", created_at: daysFromNow(-2) }] : []),
    ],
    next_task: i % 4 === 3 ? null : { title: pick(["Send comps", "Schedule private tour", "Follow-up call", "Share disclosure package", "Confirm proof of funds"]), due_at: daysFromNow((i % 6) - 1, 17) },
    last_activity_at: daysFromNow(-(i % 7), 12),
    created_at: daysFromNow(-30 + i),
  };
});

// ------------------------------------------------------------------ property management
const unit = (label: string, beds: number, baths: number, sqft: number, rent: number, status: "VACANT" | "OCCUPIED" | "MAINTENANCE") => ({
  id: uid(10),
  label,
  beds,
  baths,
  sqft,
  rent_cents: rent * 100,
  status,
});

export const PROPERTIES: ManagedProperty[] = [
  {
    id: uid(10),
    organization_id: PM_ORG.id,
    owner: { name: "Whitfield Family Trust", email: "office@whitfieldtrust.example" },
    listing_id: null,
    name: "The Canon Residences",
    address: { line1: "412 N Canon Dr", city: "Beverly Hills", state: "CA", zip: "90210", country: "US", neighborhood: "Beverly Hills" },
    location: { lat: 34.0716, lng: -118.4012 },
    units: [unit("PH-A", 3, 3, 2900, 32_000, "OCCUPIED"), unit("401", 2, 2, 1850, 18_500, "OCCUPIED"), unit("302", 2, 2, 1800, 17_800, "VACANT"), unit("201", 1, 1, 1100, 11_200, "OCCUPIED")],
    management_fee_bps: 800,
    cover_url: img("1545324418-cc1a3fa10c00", 1200),
  },
  {
    id: uid(10),
    organization_id: PM_ORG.id,
    owner: { name: "Harbor Point Holdings LLC", email: "am@harborpoint.example" },
    listing_id: null,
    name: "Bayshore Villas",
    address: { line1: "2100 Bay Dr", city: "Miami Beach", state: "FL", zip: "33141", country: "US", neighborhood: "North Bay Village" },
    location: { lat: 25.8487, lng: -80.1528 },
    units: [unit("Villa 1", 4, 4, 3600, 24_000, "OCCUPIED"), unit("Villa 2", 4, 4, 3600, 24_000, "MAINTENANCE"), unit("Villa 3", 3, 3, 2800, 19_000, "OCCUPIED")],
    management_fee_bps: 900,
    cover_url: img("1512917774080-9991f1c4c750", 1200),
  },
  {
    id: uid(10),
    organization_id: PM_ORG.id,
    owner: { name: "M. & E. Lindqvist", email: "lindqvist@example.com" },
    listing_id: null,
    name: "Greenwich Lofts",
    address: { line1: "355 Greenwich St", city: "New York", state: "NY", zip: "10013", country: "US", neighborhood: "Tribeca" },
    location: { lat: 40.7187, lng: -74.0105 },
    units: [unit("5A", 3, 2, 2400, 21_500, "OCCUPIED"), unit("4B", 2, 2, 1700, 15_900, "OCCUPIED"), unit("3C", 1, 1, 980, 8_900, "VACANT")],
    management_fee_bps: 750,
    cover_url: img("1515263487990-61b07816b324", 1200),
  },
];

const tenants = [
  TENANT,
  asUser({ id: uid(2), name: "Priya Raman", email: "priya.raman@example.com", avatar_url: null as unknown as string }),
  asUser({ id: uid(2), name: "Lucas Meyer", email: "lucas.meyer@example.com", avatar_url: null as unknown as string }),
  asUser({ id: uid(2), name: "Elena Rossi", email: "elena.rossi@example.com", avatar_url: null as unknown as string }),
  asUser({ id: uid(2), name: "Marco Silva", email: "marco.silva@example.com", avatar_url: null as unknown as string }),
  asUser({ id: uid(2), name: "Hannah Cole", email: "hannah.cole@example.com", avatar_url: null as unknown as string }),
];

const occupied = PROPERTIES.flatMap((p) => p.units.filter((u) => u.status !== "VACANT").map((u) => ({ p, u })));
export const LEASES: Lease[] = occupied.slice(0, tenants.length).map(({ p, u }, i) => ({
  id: uid(11),
  unit: { id: u.id, label: u.label, beds: u.beds, baths: u.baths, sqft: u.sqft },
  property: { id: p.id, name: p.name, city: p.address.city, cover_url: p.cover_url },
  tenant: summary(tenants[i]!),
  start_date: dateOnly(daysFromNow(-200 - i * 30)),
  end_date: dateOnly(daysFromNow(165 + i * 30)),
  rent_cents: u.rent_cents,
  deposit_cents: u.rent_cents * 2,
  due_day: 1,
  status: "ACTIVE",
  autopay: i % 2 === 1,
}));
LEASES.push({
  id: uid(11),
  unit: { id: PROPERTIES[2]!.units[2]!.id, label: "3C", beds: 1, baths: 1, sqft: 980 },
  property: { id: PROPERTIES[2]!.id, name: PROPERTIES[2]!.name, city: PROPERTIES[2]!.address.city, cover_url: PROPERTIES[2]!.cover_url },
  tenant: { id: uid(2), name: "Ava Thompson", email: "ava.thompson@example.com", avatar_url: null, phone: null },
  start_date: dateOnly(daysFromNow(29)),
  end_date: dateOnly(daysFromNow(394)),
  rent_cents: 8_900_00,
  deposit_cents: 17_800_00,
  due_day: 1,
  status: "DRAFT",
  autopay: false,
});

const months = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
export const RENT_INVOICES: RentInvoice[] = LEASES.filter((l) => l.status === "ACTIVE").flatMap((lease, li) =>
  months.map((period, mi) => {
    const isCurrent = period === "2026-12";
    const overdue = !isCurrent && mi === 4 && li === 2;
    const status: RentInvoice["status"] = isCurrent ? (li === 1 ? "PAID" : "OPEN") : overdue ? "OVERDUE" : "PAID";
    return {
      id: uid(12),
      lease_id: lease.id,
      period,
      amount_cents: lease.rent_cents,
      late_fee_cents: overdue ? Math.round(lease.rent_cents * 0.05) : 0,
      status,
      due_date: `${period}-0${lease.due_day}`,
      paid_at: status === "PAID" ? `${period}-0${lease.due_day}T14:00:00.000Z` : null,
      payment_intent_client_secret: null,
      total_due_cents: lease.rent_cents + (overdue ? Math.round(lease.rent_cents * 0.05) : 0),
      tenant: lease.tenant,
      unit: { id: lease.unit.id, label: lease.unit.label },
      property: { id: lease.property.id, name: lease.property.name, city: lease.property.city },
    };
  }),
);

const mr = (lease: Lease, title: string, description: string, category: MaintenanceRequest["category"], priority: MaintenanceRequest["priority"], status: MaintenanceRequest["status"], ago: number, vendor: MaintenanceRequest["vendor"] = null, cost: number | null = null, photos: string[] = []): MaintenanceRequest => ({
  id: uid(13),
  unit: { id: lease.unit.id, label: lease.unit.label },
  property: { id: lease.property.id, name: lease.property.name, city: lease.property.city },
  tenant: lease.tenant,
  title,
  description,
  category,
  priority,
  status,
  vendor,
  photos,
  cost_cents: cost === null ? null : cost * 100,
  created_at: daysFromNow(-ago),
  resolved_at: status === "RESOLVED" || status === "CLOSED" ? daysFromNow(-ago + 2) : null,
});
const [l0, l1, l2, l3, l4] = LEASES as [Lease, Lease, Lease, Lease, Lease];
export const MAINTENANCE: MaintenanceRequest[] = [
  mr(l0, "Steam shower not heating", "The steam generator in the primary bath stopped producing steam this morning.", "PLUMBING", "HIGH", "ASSIGNED", 1, { name: "Pacific Spa Services", phone: "+1 (310) 555-0190" }, null, [img("1600566752355-35792bedcfea", 600)]),
  mr(l0, "Terrace lighting flickering", "Two of the terrace sconces flicker after sunset.", "ELECTRICAL", "NORMAL", "OPEN", 0),
  mr(l1, "Wine fridge temperature alarm", "The under-counter wine fridge shows E2 and is at 64°F.", "APPLIANCE", "NORMAL", "IN_PROGRESS", 3, { name: "Sub-Zero Factory Service", phone: "+1 (800) 555-0110" }),
  mr(l2, "Pool pump noise", "Grinding noise from the pool equipment room.", "POOL", "HIGH", "OPEN", 1),
  mr(l3, "AC not cooling — Villa 2", "Upstairs zone stuck at 82°F.", "HVAC", "EMERGENCY", "IN_PROGRESS", 0, { name: "Coastal Air", phone: "+1 (305) 555-0144" }),
  mr(l4, "Gate keypad unresponsive", "Front gate keypad does not accept codes.", "SECURITY", "HIGH", "RESOLVED", 6, { name: "Sentinel Security", phone: "+1 (212) 555-0181" }, 420),
  mr(l2, "Kitchen faucet drip", "Slow drip from the pot filler.", "PLUMBING", "LOW", "CLOSED", 14, { name: "Tribeca Plumbing Co.", phone: "+1 (212) 555-0133" }, 180),
];

// ------------------------------------------------------------------ ledger
const acct = (kind: LedgerAccount["kind"], owner_type: LedgerAccount["owner_type"], owner_id: string, owner_name: string, balance: number): LedgerAccount => ({
  id: uid(14),
  owner_type,
  owner_id,
  name: `${owner_name} · ${kind.toLowerCase().replace(/_/g, " ")}`,
  kind,
  balance_cents: balance,
});
export const LEDGER_ACCOUNTS: LedgerAccount[] = [
  acct("CASH", "ORGANIZATION", BROKERAGE.id, BROKERAGE.name, 4_218_600_00),
  acct("ESCROW", "ORGANIZATION", BROKERAGE.id, BROKERAGE.name, 870_000_00),
  acct("COMMISSION_RECEIVABLE", "ORGANIZATION", BROKERAGE.id, BROKERAGE.name, 261_000_00),
  acct("BROKERAGE_REVENUE", "ORGANIZATION", BROKERAGE.id, BROKERAGE.name, -1_487_250_00),
  acct("AGENT_PAYABLE", "USER", OLIVIA.id, OLIVIA.name, -312_400_00),
  acct("AGENT_PAYABLE", "USER", MARCUS.id, MARCUS.name, -198_750_00),
  acct("AGENT_PAYABLE", "USER", SOFIA.id, SOFIA.name, -151_200_00),
  acct("CASH", "ORGANIZATION", PM_ORG.id, PM_ORG.name, 612_400_00),
  acct("RENT_RECEIVABLE", "ORGANIZATION", PM_ORG.id, PM_ORG.name, 84_200_00),
  acct("OWNER_PAYABLE", "ORGANIZATION", PM_ORG.id, PM_ORG.name, -540_900_00),
  acct("PM_FEE_REVENUE", "ORGANIZATION", PM_ORG.id, PM_ORG.name, -71_500_00),
];
export const LEDGER_ENTRIES: LedgerEntry[] = [];
function post(memo: string, ago: number, lines: [LedgerAccount, "DEBIT" | "CREDIT", number][], kind = "COMMISSION") {
  const tx = uid(15);
  for (const [a, direction, amount] of lines) {
    LEDGER_ENTRIES.push({ id: uid(15), transaction_id: tx, account_id: a.id, direction, amount_cents: amount, memo, created_at: daysFromNow(-ago, 13), transaction_kind: kind });
  }
  return tx;
}

// commissions from sold listings
const soldListings = LISTINGS.filter((l) => l.status === "SOLD");
export const COMMISSIONS: CommissionPosting[] = soldListings.map((l, i) => {
  const price = l.sold_price_cents ?? 0;
  const gross = Math.round(price * 0.025);
  const agentPct = l.agent.id === OLIVIA.id ? 0.7 : 0.65;
  const referral = i % 5 === 0 ? Math.round(gross * 0.1) : 0;
  const agentCents = Math.round((gross - referral) * agentPct);
  const brokerageCents = gross - referral - agentCents;
  const [cash, , , revenue] = LEDGER_ACCOUNTS as LedgerAccount[];
  const payable = LEDGER_ACCOUNTS.find((a) => a.kind === "AGENT_PAYABLE" && a.owner_id === l.agent.id) as LedgerAccount;
  const tx = post(`Commission — ${l.title}`, Math.round(((l.sold_at ? NOW.getTime() - new Date(l.sold_at).getTime() : 0) / day) || 1), [
    [cash!, "DEBIT", gross],
    [payable, "CREDIT", agentCents],
    [revenue!, "CREDIT", brokerageCents + referral],
  ]);
  return {
    transaction_id: tx,
    occurred_at: l.sold_at ?? NOW.toISOString(),
    memo: `Commission — ${l.title}`,
    deal_id: uid(8),
    listing_title: l.title,
    listing: listingSummary(l),
    price_cents: price,
    agent_name: l.agent.name,
    agent_id: l.agent.id,
    agent: { id: l.agent.id, name: l.agent.name, email: l.agent.email, phone: l.agent.phone, avatar_url: l.agent.photo_url },
    total_cents: gross,
    agent_cents: agentCents,
    brokerage_cents: brokerageCents,
    referral_cents: referral,
    entries: [
      { account: cash!.name, kind: cash!.kind, direction: "DEBIT", amount_cents: gross },
      { account: payable.name, kind: payable.kind, direction: "CREDIT", amount_cents: agentCents },
      { account: revenue!.name, kind: revenue!.kind, direction: "CREDIT", amount_cents: brokerageCents + referral },
    ],
  };
});
{
  const pmCash = LEDGER_ACCOUNTS[7]!;
  const rr = LEDGER_ACCOUNTS[8]!;
  const op = LEDGER_ACCOUNTS[9]!;
  const fee = LEDGER_ACCOUNTS[10]!;
  RENT_INVOICES.filter((r) => r.status === "PAID")
    .slice(0, 12)
    .forEach((r, i) => {
      const feeCents = Math.round(r.amount_cents * 0.08);
      post(`Rent ${r.period} — ${r.property?.name} ${r.unit?.label}`, 30 - i, [
        [pmCash, "DEBIT", r.amount_cents],
        [rr, "CREDIT", r.amount_cents],
      ]);
      post(`Allocation ${r.period} — ${r.property?.name} ${r.unit?.label}`, 30 - i, [
        [rr, "DEBIT", r.amount_cents],
        [op, "CREDIT", r.amount_cents - feeCents],
        [fee, "CREDIT", feeCents],
      ]);
    });
  post("Earnest money received — Harrison Street Loft", 21, [
    [LEDGER_ACCOUNTS[0]!, "DEBIT", 870_000_00],
    [LEDGER_ACCOUNTS[1]!, "CREDIT", 870_000_00],
  ]);
}

// ------------------------------------------------------------------ integrations
export const WEBHOOK_ENDPOINTS: WebhookEndpoint[] = [
  { id: uid(17), url: "https://hooks.aurum-media.example/listings", events: ["listing.published", "listing.updated", "listing.status_changed"], active: true, secret: "whsec_8c1d2e9f2a…", created_at: daysFromNow(-90) },
  { id: uid(17), url: "https://crm.partner.example/aurum/webhooks", events: ["lead.created", "offer.submitted", "deal.closed"], active: true, secret: "whsec_77b0a541c7…", created_at: daysFromNow(-45) },
];
const deliveryStatuses: WebhookDelivery["status"][] = ["SUCCEEDED", "SUCCEEDED", "SUCCEEDED", "FAILED", "SUCCEEDED", "DEAD", "PENDING", "SUCCEEDED", "SUCCEEDED", "FAILED", "SUCCEEDED", "SUCCEEDED"];
export const WEBHOOK_DELIVERIES: WebhookDelivery[] = deliveryStatuses.map((status, i) => {
  const ep = WEBHOOK_ENDPOINTS[i % 2]!;
  const event = ep.events[i % ep.events.length]!;
  return {
    id: uid(18),
    endpoint_id: ep.id,
    endpoint_url: ep.url,
    event_id: uid(18),
    event_type: event,
    status,
    attempts: status === "DEAD" ? 8 : status === "FAILED" ? 3 : status === "PENDING" ? 0 : 1,
    last_status_code: status === "SUCCEEDED" ? 200 : status === "PENDING" ? null : i % 2 ? 503 : 500,
    last_error: status === "SUCCEEDED" || status === "PENDING" ? null : status === "DEAD" ? "Max attempts exceeded (8) — moved to dead-letter queue" : "Upstream responded 503 Service Unavailable",
    next_attempt_at: status === "FAILED" ? daysFromNow(0, 16 + i) : status === "PENDING" ? daysFromNow(0, 15) : null,
    payload: { id: `evt_${(1000 + i).toString(36)}`, type: event, created_at: daysFromNow(-i * 0.3) },
    created_at: new Date(NOW.getTime() - i * 3.3 * 3600_000).toISOString(),
    delivered_at: status === "SUCCEEDED" ? new Date(NOW.getTime() - i * 3.3 * 3600_000 + 800).toISOString() : null,
  };
});

// ------------------------------------------------------------------ notifications
const notif = (title: string, body: string, link: string | null, ago: number, read = false, kind = "info"): Notification => ({
  id: uid(19),
  kind,
  title,
  body,
  link,
  read_at: read ? daysFromNow(-ago + 0.1) : null,
  created_at: new Date(NOW.getTime() - ago * 3600_000).toISOString(),
});
export const NOTIFICATIONS: Record<string, Notification[]> = {
  [CLIENT.id]: [
    notif("Counter-offer received", "Marcus Reed countered on Franklin Street Penthouse at $24.1M.", "/account/offers", 2, false, "offer.countered"),
    notif("Showing confirmed", "Carbon Beach House · Friday 11:00 AM with Olivia Laurent.", "/account/showings", 6, false, "showing.confirmed"),
    notif("2 new matches", "Your saved search “Malibu oceanfront” has 2 new listings.", "/search?neighborhood=Malibu", 20, false, "saved_search.match"),
    notif("Private access approved", "You can now view the Malibu Colony private exclusive.", `/listings/${pe[1]!.slug}`, 48, true, "private_access.approved"),
    notif("Earnest money due", "Fund $612,000 earnest money for Broad Beach Pavilion by tomorrow.", "/account/deals", 50, true, "deal.earnest_due"),
  ],
  [TENANT.id]: [
    notif("December rent is due", "$32,000 is due on Dec 1 for The Canon Residences PH-A.", "/account/rent", 30, false, "rent.due"),
    notif("Maintenance update", "Pacific Spa Services has been assigned to your request.", "/account/maintenance", 10, false, "maintenance.assigned"),
  ],
  [OLIVIA.id]: [
    notif("New offer received", "Henry Caldwell submitted $36M cash on The Roxbury Residence.", "/agent/offers", 20, false, "offer.submitted"),
    notif("Showing requested", "Henry Caldwell requested a showing at The Roxbury Residence.", "/agent/showings", 30, false, "showing.requested"),
  ],
  [MARCUS.id]: [],
  [SOFIA.id]: [],
  [BROKER.id]: [notif("Webhook moved to DLQ", "A delivery to crm.partner.example exhausted retries.", "/broker/integrations", 5, false, "webhook.dead")],
  [MANAGER.id]: [notif("Emergency maintenance", "AC not cooling — Bayshore Villas, Villa 2.", "/manage/maintenance", 3, false, "maintenance.emergency")],
};

export const ACTIVITY: ActivityItem[] = [
  { id: uid(20), type: "offer.submitted", aggregate_type: "offer", aggregate_id: uid(20), payload: {}, kind: "offer", title: "New offer on The Roxbury Residence", body: "$36,000,000 · all cash", link: "/agent/offers", created_at: daysFromNow(-1, 10) },
  { id: uid(20), type: "showing.requested", aggregate_type: "showing", aggregate_id: uid(20), payload: {}, kind: "showing", title: "Showing requested — Roxbury Residence", body: "Henry Caldwell · 2 slots", link: "/agent/showings", created_at: daysFromNow(-1, 9) },
  { id: uid(20), type: "lead.created", aggregate_type: "lead", aggregate_id: uid(20), payload: {}, kind: "lead", title: "New lead from inquiry", body: "Leonardo Bianchi · budget $40–60M", link: "/agent/pipeline", created_at: daysFromNow(-1, 8) },
  { id: uid(20), type: "private_access.requested", aggregate_type: "private_access", aggregate_id: uid(20), payload: {}, kind: "private_access", title: "Private access request", body: "Isabella Moreau · Trousdale Estates", link: "/agent/private-access", created_at: daysFromNow(-2, 16) },
  { id: uid(20), type: "deal.milestone_updated", aggregate_type: "deal", aggregate_id: uid(20), payload: {}, kind: "deal", title: "Inspection completed", body: "Broad Beach Pavilion · no material issues", link: "/agent/deals", created_at: daysFromNow(-3, 12) },
];

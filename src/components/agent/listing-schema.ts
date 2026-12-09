import { z } from "zod";
import type { Listing, ListingCreateInput } from "@/lib/api/types";

const optNum = z.union([z.number().nonnegative("Must be positive"), z.nan()]).optional();
const reqInt = (label: string) => z.number({ invalid_type_error: `Enter ${label}` }).int().nonnegative();

export const listingFormSchema = z.object({
  title: z.string().min(3, "Give the listing a title"),
  headline: z.string().min(8, "Write a one-line headline").max(140),
  description: z.string().max(5000).optional(),
  kind: z.enum(["SALE", "LEASE"]),
  visibility: z.enum(["PUBLIC", "PRIVATE_EXCLUSIVE"]),
  property_type: z.enum(["SINGLE_FAMILY", "CONDO", "PENTHOUSE", "ESTATE", "VILLA", "TOWNHOUSE", "LAND"]),
  price: z.number({ invalid_type_error: "Enter a price" }).positive("Enter a price"),
  beds: reqInt("bedrooms"),
  baths: reqInt("bathrooms"),
  half_baths: reqInt("half baths"),
  interior_sqft: z.number({ invalid_type_error: "Enter interior size" }).int().positive("Enter interior size"),
  lot_sqft: optNum,
  year_built: z.union([z.number().int().min(1700, "Too early").max(2030, "Too late"), z.nan()]).optional(),
  parking: optNum,
  hoa_monthly: optNum,
  tax_yearly: optNum,
  line1: z.string().min(3, "Street address required"),
  city: z.string().min(2, "City required"),
  state: z.string().min(2, "State required").max(2, "Use the 2-letter code"),
  zip: z.string().regex(/^\d{5}$/, "5-digit ZIP"),
  neighborhood: z.string().min(2, "Neighborhood required"),
  lat: z.number({ invalid_type_error: "Place the pin" }).min(-90).max(90),
  lng: z.number({ invalid_type_error: "Place the pin" }).min(-180).max(180),
  features: z.array(z.string()),
  amenities: z.array(z.string()),
  views: z.array(z.string()),
});
export type ListingFormValues = z.infer<typeof listingFormSchema>;

export const STEP_FIELDS: (keyof ListingFormValues)[][] = [
  ["title", "headline", "description", "kind", "visibility", "property_type", "price"],
  ["beds", "baths", "half_baths", "interior_sqft", "lot_sqft", "year_built", "parking", "hoa_monthly", "tax_yearly"],
  ["line1", "city", "state", "zip", "neighborhood", "lat", "lng"],
  ["features", "amenities", "views"],
];

const nn = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? null : v);
const cents = (v: number | undefined) => (v === undefined || Number.isNaN(v) ? null : Math.round(v * 100));

export function toListingInput(v: ListingFormValues): ListingCreateInput {
  return {
    title: v.title,
    headline: v.headline,
    description: v.description ?? "",
    kind: v.kind,
    visibility: v.visibility,
    property_type: v.property_type,
    price_cents: Math.round(v.price * 100),
    beds: v.beds,
    baths: v.baths,
    half_baths: v.half_baths,
    interior_sqft: v.interior_sqft,
    lot_sqft: nn(v.lot_sqft),
    year_built: nn(v.year_built),
    parking: nn(v.parking) ?? undefined,
    hoa_cents_monthly: cents(v.hoa_monthly),
    tax_cents_yearly: cents(v.tax_yearly),
    address: { line1: v.line1, city: v.city, state: v.state.toUpperCase(), zip: v.zip, country: "US", neighborhood: v.neighborhood },
    location: { lat: v.lat, lng: v.lng },
    features: v.features,
    amenities: v.amenities,
    views: v.views,
  };
}

export function fromListing(l?: Listing | null): ListingFormValues {
  if (!l)
    return {
      title: "",
      headline: "",
      description: "",
      kind: "SALE",
      visibility: "PUBLIC",
      property_type: "SINGLE_FAMILY",
      price: Number.NaN,
      beds: 4,
      baths: 4,
      half_baths: 1,
      interior_sqft: Number.NaN,
      lot_sqft: Number.NaN,
      year_built: Number.NaN,
      parking: 2,
      hoa_monthly: Number.NaN,
      tax_yearly: Number.NaN,
      line1: "",
      city: "Beverly Hills",
      state: "CA",
      zip: "90210",
      neighborhood: "Beverly Hills",
      lat: 34.0736,
      lng: -118.4004,
      features: [],
      amenities: [],
      views: [],
    };
  const d = (c: number | null) => (c === null ? Number.NaN : c / 100);
  const n = (x: number | null) => (x === null ? Number.NaN : x);
  return {
    title: l.title,
    headline: l.headline,
    description: l.description,
    kind: l.kind,
    visibility: l.visibility,
    property_type: l.property_type,
    price: d(l.price_cents),
    beds: l.beds,
    baths: l.baths,
    half_baths: l.half_baths,
    interior_sqft: n(l.interior_sqft),
    lot_sqft: n(l.lot_sqft),
    year_built: n(l.year_built),
    parking: n(l.parking),
    hoa_monthly: d(l.hoa_cents_monthly),
    tax_yearly: d(l.tax_cents_yearly),
    line1: l.address.line1 ?? "",
    city: l.address.city,
    state: l.address.state,
    zip: l.address.zip ?? "",
    neighborhood: l.address.neighborhood,
    lat: l.location?.lat ?? Number.NaN,
    lng: l.location?.lng ?? Number.NaN,
    features: l.features,
    amenities: l.amenities,
    views: l.views,
  };
}

export const FEATURE_OPTIONS = [
  "Infinity pool", "Wine cellar", "Home theater", "Smart home", "Elevator", "Gym", "Spa", "Guest house", "Ocean view", "Rooftop terrace",
  "Private beach", "Boat dock", "Tennis court", "Chef's kitchen", "Fireplace", "Ski-in/ski-out", "Doorman", "Private garden", "Gated", "Solar",
];
export const AMENITY_OPTIONS = ["24/7 security", "Concierge", "Valet", "Staff quarters", "EV charging", "Generator", "Motor court", "Sauna", "Steam room", "Golf simulator"];
export const VIEW_OPTIONS = ["Ocean", "City", "Canyon", "Mountain", "Bay", "Park", "Skyline", "Golf course"];

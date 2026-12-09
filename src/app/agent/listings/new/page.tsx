import type { Metadata } from "next";
import { ListingEditor } from "@/components/agent/listing-editor";

export const metadata: Metadata = { title: "New listing" };

export default function NewListingPage() {
  return <ListingEditor />;
}

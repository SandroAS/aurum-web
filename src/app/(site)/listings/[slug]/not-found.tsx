import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ListingNotFound() {
  return (
    <div className="container-page flex min-h-[70vh] flex-col items-center justify-center gap-5 pt-20 text-center">
      <p className="eyebrow">Residence unavailable</p>
      <h1 className="font-serif text-4xl md:text-5xl">This home is no longer on the market</h1>
      <p className="max-w-md text-muted-foreground">It may have sold privately or been withdrawn. Explore similar residences below.</p>
      <Button asChild>
        <Link href="/search">Browse the collection</Link>
      </Button>
    </div>
  );
}

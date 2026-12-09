import { ListingCardSkeleton } from "@/components/listing/listing-card";

export default function Loading() {
  return (
    <div className="pt-16 md:pt-20" aria-busy="true" aria-label="Loading results">
      <div className="h-[61px] border-b" />
      <div className="grid lg:grid-cols-2">
        <div className="grid gap-x-5 gap-y-10 p-6 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </div>
        <div className="hidden h-[calc(100dvh-8rem)] animate-pulse bg-muted lg:block" />
      </div>
    </div>
  );
}

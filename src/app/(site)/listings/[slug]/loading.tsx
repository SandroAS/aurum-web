import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="container-page pt-24" aria-busy="true" aria-label="Loading residence">
      <Skeleton className="h-[58vh] w-full rounded-xl md:h-[72vh]" />
      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-14 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="mt-6 h-24 w-full" />
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import type { Geo } from "@/lib/api/types";
import { MapErrorBoundary } from "@/components/map/map-error-boundary";
import { MapSkeleton } from "@/components/map/map-fallback";

const LocationMap = dynamic(() => import("@/components/map/location-map"), { ssr: false, loading: () => <MapSkeleton className="h-full" /> });

export function ListingMap({ location, label, approximate }: { location: Geo; label: string; approximate?: boolean }) {
  return (
    <div className="h-80 overflow-hidden rounded-xl border md:h-96">
      <MapErrorBoundary className="h-full">
        <LocationMap location={location} label={label} approximate={approximate} />
      </MapErrorBoundary>
    </div>
  );
}

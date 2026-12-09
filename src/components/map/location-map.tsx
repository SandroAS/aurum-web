"use client";

import Map, { Marker, NavigationControl } from "react-map-gl/maplibre";
import type { Geo } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { MapFallback, MapSkeleton } from "./map-fallback";
import { useMapStyle, useWebGLSupport } from "./map-style";

/** Small static-feeling map for a single property. `approximate` draws a radius instead of a pin. */
export default function LocationMap({ location, label, approximate, className }: { location: Geo; label: string; approximate?: boolean; className?: string }) {
  const webgl = useWebGLSupport();
  const style = useMapStyle();
  if (webgl === null) return <MapSkeleton className={className} />;
  if (!webgl) return <MapFallback className={className} />;
  return (
    <div className={cn("relative h-full w-full", className)}>
      <Map
        mapStyle={style}
        initialViewState={{ longitude: location.lng, latitude: location.lat, zoom: approximate ? 11.5 : 13.5 }}
        style={{ width: "100%", height: "100%" }}
        scrollZoom={false}
        attributionControl={{ compact: true }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        <Marker longitude={location.lng} latitude={location.lat} anchor={approximate ? "center" : "bottom"}>
          {approximate ? (
            <span aria-label={`Approximate location of ${label}`} className="block size-28 rounded-full border-2 border-gold bg-gold/20" />
          ) : (
            <span aria-label={label} className="flex flex-col items-center">
              <span className="flex size-10 items-center justify-center rounded-full border-2 border-white bg-ink font-serif text-sm text-gold shadow-xl">A</span>
              <span className="h-3 w-0.5 bg-ink" />
            </span>
          )}
        </Marker>
      </Map>
    </div>
  );
}

"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Map, { Marker, NavigationControl, type MapLayerMouseEvent } from "react-map-gl/maplibre";

const STYLE = "https://tiles.openfreemap.org/styles/positron";

/** Click-to-place map for the listing wizard. Loaded client-only via next/dynamic. */
export default function LocationMap({ lat, lng, onChange }: { lat: number; lng: number; onChange: (lat: number, lng: number) => void }) {
  const valid = Number.isFinite(lat) && Number.isFinite(lng);
  return (
    <div className="h-72 overflow-hidden rounded-xl border">
      <Map
        initialViewState={{ latitude: valid ? lat : 34.07, longitude: valid ? lng : -118.4, zoom: valid ? 13 : 9 }}
        mapStyle={STYLE}
        onClick={(e: MapLayerMouseEvent) => onChange(+e.lngLat.lat.toFixed(5), +e.lngLat.lng.toFixed(5))}
        cursor="crosshair"
        attributionControl={{ compact: true }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        {valid ? (
          <Marker
            latitude={lat}
            longitude={lng}
            anchor="bottom"
            draggable
            onDragEnd={(e) => onChange(+e.lngLat.lat.toFixed(5), +e.lngLat.lng.toFixed(5))}
          >
            <span className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-ink text-gold shadow-lg" aria-label="Listing location">
              ◆
            </span>
          </Marker>
        ) : null}
      </Map>
    </div>
  );
}

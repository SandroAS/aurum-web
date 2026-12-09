"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Map, { Marker, NavigationControl, type MapRef, type ViewStateChangeEvent } from "react-map-gl/maplibre";
import Supercluster from "supercluster";
import { LockIcon, XIcon } from "lucide-react";
import type { MapPoint } from "@/lib/api/types";
import { formatPriceShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MapFallback, MapSkeleton } from "./map-fallback";
import { useMapStyle, useWebGLSupport } from "./map-style";

type BBox = [number, number, number, number];
type PointProps = { id: string; slug: string; price: number | null; cover: string | null; beds: number; baths: number };

const US_BOUNDS: BBox = [-124, 24, -70, 49];

function boundsOf(points: MapPoint[]): BBox | null {
  if (!points.length) return null;
  let [minLng, minLat, maxLng, maxLat] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) {
    minLng = Math.min(minLng, p.location.lng);
    maxLng = Math.max(maxLng, p.location.lng);
    minLat = Math.min(minLat, p.location.lat);
    maxLat = Math.max(maxLat, p.location.lat);
  }
  const pad = 0.01;
  return [minLng - pad, minLat - pad, maxLng + pad, maxLat + pad];
}

export interface SearchMapProps {
  points: MapPoint[];
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  /** current bbox filter from the URL, if any */
  bbox: number[];
  searchAsMove: boolean;
  onBoundsChange: (bbox: BBox) => void;
  className?: string;
}

/**
 * Price-pill map with client-side clustering (supercluster). Pills and list
 * cards share hover state; moving the map can drive the `bbox` URL filter.
 */
export default function SearchMap({ points: allPoints, hoveredId, onHover, bbox, searchAsMove, onBoundsChange, className }: SearchMapProps) {
  // Teasers of private exclusives carry no coordinates (`location: null`) — they can't be pinned.
  const points = useMemo(() => allPoints.filter((p) => p.location != null), [allPoints]);
  const webgl = useWebGLSupport();
  const style = useMapStyle();
  const ref = useRef<MapRef>(null);
  const [view, setView] = useState<{ bounds: BBox; zoom: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const fittedFor = useRef<string>("");

  const index = useMemo(() => {
    const sc = new Supercluster<PointProps>({ radius: 64, maxZoom: 15 });
    sc.load(
      points.map((p) => ({
        type: "Feature" as const,
        properties: { id: p.id, slug: p.slug, price: p.price_cents, cover: p.cover_url, beds: p.beds, baths: p.baths },
        geometry: { type: "Point" as const, coordinates: [p.location.lng, p.location.lat] },
      })),
    );
    return sc;
  }, [points]);

  const clusters = useMemo(() => (view ? index.getClusters(view.bounds, Math.round(view.zoom)) : []), [index, view]);

  const syncView = useCallback(() => {
    const m = ref.current;
    if (!m) return;
    const b = m.getBounds();
    setView({ bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: m.getZoom() });
  }, []);

  // Fit to results when filters change (not when the map itself drives the bbox).
  const fitKey = points.map((p) => p.id).join(",");
  const fit = useCallback(() => {
    const m = ref.current;
    if (!m) return;
    if (bbox.length === 4) {
      if (fittedFor.current === "bbox") return;
      fittedFor.current = "bbox";
      m.fitBounds(bbox as BBox, { duration: 0 });
      return;
    }
    if (fittedFor.current === fitKey) return;
    fittedFor.current = fitKey;
    m.fitBounds(boundsOf(points) ?? US_BOUNDS, { padding: 60, maxZoom: 13, duration: 600 });
  }, [bbox, fitKey, points]);

  useEffect(() => {
    if (ref.current) fit();
  }, [fit]);

  const selectedPoint = points.find((p) => p.id === selected);

  if (webgl === null) return <MapSkeleton className={className} />;
  if (!webgl) return <MapFallback className={className} />;

  return (
    <div className={cn("relative h-full w-full", className)}>
      <Map
        ref={ref}
        mapStyle={style}
        initialViewState={{ bounds: (bbox.length === 4 ? bbox : boundsOf(points) ?? US_BOUNDS) as BBox, fitBoundsOptions: { padding: 60, maxZoom: 13 } }}
        style={{ width: "100%", height: "100%" }}
        onLoad={() => {
          fittedFor.current = bbox.length === 4 ? "bbox" : fitKey;
          syncView();
        }}
        onMove={syncView}
        onMoveEnd={(e: ViewStateChangeEvent) => {
          syncView();
          // Only user gestures (not our own fitBounds) update the URL.
          if (searchAsMove && e.originalEvent) {
            const b = e.target.getBounds();
            fittedFor.current = "bbox";
            onBoundsChange([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
          }
        }}
        onClick={() => setSelected(null)}
        attributionControl={{ compact: true }}
        cooperativeGestures={false}
      >
        <NavigationControl position="top-right" showCompass={false} />
        {clusters.map((c) => {
          const [lng, lat] = c.geometry.coordinates as [number, number];
          if ("cluster" in c.properties && c.properties.cluster) {
            const cp = c.properties as Supercluster.ClusterProperties;
            const count = cp.point_count;
            const size = Math.min(64, 34 + Math.log2(count) * 7);
            return (
              <Marker key={`c-${cp.cluster_id}`} longitude={lng} latitude={lat}>
                <button
                  type="button"
                  aria-label={`${count} residences — zoom in`}
                  onClick={(e) => {
                    e.stopPropagation();
                    const zoom = Math.min(index.getClusterExpansionZoom(cp.cluster_id), 16);
                    ref.current?.easeTo({ center: [lng, lat], zoom, duration: 600 });
                  }}
                  style={{ width: size, height: size }}
                  className="flex items-center justify-center rounded-full border-2 border-white bg-ink/90 font-serif text-sm text-ivory shadow-lg ring-4 ring-gold/30 transition-transform hover:scale-110 dark:border-ink dark:bg-gold dark:text-ink"
                >
                  {count}
                </button>
              </Marker>
            );
          }
          const p = c.properties as PointProps;
          const active = hoveredId === p.id || selected === p.id;
          return (
            <Marker key={p.id} longitude={lng} latitude={lat} anchor="bottom" style={{ zIndex: active ? 10 : 1 }}>
              <button
                type="button"
                aria-label={`${p.price === null ? "Private exclusive" : formatPriceShort(p.price)} — show details`}
                onMouseEnter={() => onHover(p.id)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(p.id)}
                onBlur={() => onHover(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected(p.id);
                }}
                className={cn(
                  "relative mb-1 flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold shadow-md transition-all duration-150",
                  "after:absolute after:left-1/2 after:top-full after:-translate-x-1/2 after:border-x-[5px] after:border-t-[5px] after:border-x-transparent",
                  active
                    ? "scale-110 border-ink bg-ink text-ivory after:border-t-ink dark:border-gold dark:bg-gold dark:text-ink dark:after:border-t-gold"
                    : "border-border bg-card text-foreground after:border-t-card hover:border-gold",
                )}
              >
                {p.price === null ? <LockIcon className="size-3" aria-hidden /> : null}
                {p.price === null ? "Private" : formatPriceShort(p.price)}
              </button>
            </Marker>
          );
        })}
      </Map>

      {selectedPoint ? (
        <div className="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-sm animate-fade-up overflow-hidden rounded-xl border bg-card shadow-2xl">
          <Link href={`/listings/${selectedPoint.slug}`} className="flex gap-3 p-2 pr-10">
            <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-muted">
              {selectedPoint.cover_url ? (
                <Image src={selectedPoint.cover_url} alt="" fill sizes="112px" className={cn("object-cover", selectedPoint.price_cents === null && "blur-md")} />
              ) : null}
            </div>
            <div className="min-w-0 self-center">
              <p className="tabular font-serif text-xl">{selectedPoint.price_cents === null ? "Price upon request" : formatPriceShort(selectedPoint.price_cents)}</p>
              <p className="text-xs text-muted-foreground">
                {selectedPoint.beds} beds · {selectedPoint.baths} baths
              </p>
              <p className="mt-1 text-xs font-medium underline-offset-4 hover:underline">View residence →</p>
            </div>
          </Link>
          <button type="button" aria-label="Close preview" onClick={() => setSelected(null)} className="absolute right-2 top-2 rounded-full p-1 text-muted-foreground hover:bg-accent">
            <XIcon className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

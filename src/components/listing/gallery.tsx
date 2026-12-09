"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeftIcon, ChevronRightIcon, GridIcon, Rotate3DIcon, XIcon } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { Media } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** Editorial mosaic + full-screen lightbox (arrow keys, Esc, swipe-friendly buttons, captions, counter). */
export function Gallery({ media, title }: { media: Media[]; title: string }) {
  const photos = media.filter((m) => m.kind === "PHOTO" || m.kind === "FLOORPLAN").sort((a, b) => a.position - b.position);
  const tour = media.find((m) => m.kind === "TOUR_3D");
  const [index, setIndex] = useState<number | null>(null);
  const open = index !== null;
  const go = useCallback((d: number) => setIndex((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  if (!photos.length) return <div className="aspect-[16/7] rounded-xl bg-muted" />;
  const current = index !== null ? photos[index] : undefined;
  const alt = (m: Media, i: number) => `${title} — ${m.caption ?? `photo ${i + 1}`}`;

  return (
    <>
      <div className="relative grid h-[58vh] min-h-[340px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-xl md:h-[72vh] md:max-h-[760px]">
        {photos.slice(0, 5).map((m, i) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Open photo ${i + 1} of ${photos.length}${m.caption ? `: ${m.caption}` : ""}`}
            className={cn(
              "group relative overflow-hidden bg-muted focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold",
              i === 0 ? "col-span-4 row-span-2 md:col-span-2" : "hidden md:block",
            )}
          >
            <Image
              src={m.url}
              alt={alt(m, i)}
              fill
              priority={i === 0}
              sizes={i === 0 ? "(min-width:768px) 50vw, 100vw" : "25vw"}
              className="object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]"
            />
          </button>
        ))}
        <div className="absolute bottom-4 right-4 flex gap-2">
          {tour ? (
            <a href={tour.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-card/95 px-4 py-2 text-sm font-medium shadow-lg backdrop-blur hover:bg-card">
              <Rotate3DIcon className="size-4" /> 3D tour
            </a>
          ) : null}
          <button type="button" onClick={() => setIndex(0)} className="inline-flex items-center gap-2 rounded-full bg-card/95 px-4 py-2 text-sm font-medium shadow-lg backdrop-blur hover:bg-card">
            <GridIcon className="size-4" /> View all {photos.length} photos
          </button>
        </div>
      </div>

      <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && setIndex(null)}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/95 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col text-white outline-none" aria-describedby={undefined}>
            <div className="flex items-center justify-between px-4 py-3 sm:px-6">
              <DialogPrimitive.Title className="truncate font-serif text-lg">{title}</DialogPrimitive.Title>
              <div className="flex items-center gap-4">
                <span className="tabular text-sm text-white/70" aria-live="polite">
                  {(index ?? 0) + 1} / {photos.length}
                </span>
                <DialogPrimitive.Close className="rounded-full p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold" aria-label="Close gallery">
                  <XIcon className="size-5" />
                </DialogPrimitive.Close>
              </div>
            </div>
            <div className="relative flex-1">
              {current ? (
                <Image key={current.id} src={current.url.replace(/w=\d+/, "w=2400")} alt={alt(current, index ?? 0)} fill sizes="100vw" className="animate-in fade-in-0 object-contain duration-300" />
              ) : null}
              <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 backdrop-blur hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-gold sm:left-6">
                <ChevronLeftIcon className="size-6" />
              </button>
              <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 backdrop-blur hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-gold sm:right-6">
                <ChevronRightIcon className="size-6" />
              </button>
            </div>
            <p className="min-h-6 px-6 pt-3 text-center text-sm text-white/75">{current?.caption}</p>
            <div className="flex justify-center gap-2 overflow-x-auto px-4 py-4">
              {photos.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Photo ${i + 1}`}
                  aria-current={i === index}
                  className={cn("relative h-14 w-20 shrink-0 overflow-hidden rounded-md opacity-50 transition-opacity hover:opacity-100", i === index && "opacity-100 ring-2 ring-gold")}
                >
                  <Image src={m.url} alt="" fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

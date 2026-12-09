"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { Box, FileImageIcon, GripVerticalIcon, ImagePlusIcon, Loader2Icon, PlayIcon, Trash2Icon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Listing, Media, MediaKind } from "@/lib/api/types";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<MediaKind, string> = { PHOTO: "Photo", VIDEO: "Video", TOUR_3D: "3D tour", FLOORPLAN: "Floor plan" };
const isImage = (url: string) => /images\.unsplash\.com|\.(jpe?g|png|webp|avif)(\?|$)/i.test(url);

function Tile({ media, cover, onDelete, deleting }: { media: Media; cover: boolean; onDelete: () => void; deleting: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: media.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group relative overflow-hidden rounded-lg border bg-muted", isDragging && "z-10 shadow-2xl ring-2 ring-gold")}
    >
      <div className="relative aspect-[4/3]">
        {media.kind === "PHOTO" && isImage(media.url) ? (
          <Image src={media.url} alt={media.caption ?? "Listing media"} fill sizes="240px" className="object-cover" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
            {media.kind === "VIDEO" ? <PlayIcon /> : media.kind === "TOUR_3D" ? <Box /> : <FileImageIcon />}
            <span className="max-w-[90%] truncate text-xs">{media.url}</span>
          </div>
        )}
      </div>
      <div className="absolute left-2 top-2 flex gap-1">
        {cover ? <Badge variant="glass">Cover</Badge> : null}
        {media.kind !== "PHOTO" ? <Badge variant="glass">{KIND_LABEL[media.kind]}</Badge> : null}
      </div>
      <button
        type="button"
        className="absolute right-2 top-2 flex size-8 cursor-grab items-center justify-center rounded-md bg-black/40 text-white backdrop-blur active:cursor-grabbing"
        aria-label={`Reorder ${media.caption ?? "media"}`}
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <p className="truncate text-xs">{media.caption ?? KIND_LABEL[media.kind]}</p>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onDelete} disabled={deleting} aria-label={`Delete ${media.caption ?? "media"}`}>
          {deleting ? <Loader2Icon className="animate-spin" /> : <Trash2Icon />}
        </Button>
      </div>
    </li>
  );
}

/**
 * Media manager. Add by URL, delete, and drag to reorder. NOTE: the contract
 * has no reorder endpoint, so ordering is local to this session (visual only).
 */
export function MediaManager({ listing }: { listing: Listing }) {
  const qc = useQueryClient();
  const [order, setOrder] = useState<string[]>(() => listing.media.map((m) => m.id));
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState<MediaKind>("PHOTO");
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    setOrder((prev) => {
      const ids = listing.media.map((m) => m.id);
      return [...prev.filter((id) => ids.includes(id)), ...ids.filter((id) => !prev.includes(id))];
    });
  }, [listing.media]);

  const byId = new Map(listing.media.map((m) => [m.id, m]));
  const items = order.map((id) => byId.get(id)).filter(Boolean) as Media[];
  const refresh = () => qc.invalidateQueries({ queryKey: qk.listing(listing.id) });

  const add = useMutation({
    mutationFn: () => api.agent.addMedia(listing.id, { kind, url: url.trim(), caption: caption.trim() || undefined }),
    onSuccess: async () => {
      setUrl("");
      setCaption("");
      toast.success("Media added");
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (mediaId: string) => api.agent.deleteMedia(listing.id, mediaId),
    onMutate: (id) => setDeleting(id),
    onSuccess: async () => {
      toast.success("Media removed");
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setDeleting(null),
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    setOrder((o) => arrayMove(o, o.indexOf(String(e.active.id)), o.indexOf(String(e.over!.id))));
  };

  return (
    <div className="space-y-6">
      <form
        className="grid gap-3 rounded-xl border bg-muted/30 p-4 md:grid-cols-[140px_1fr_1fr_auto] md:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^https?:\/\//.test(url.trim())) {
            toast.error("Enter a full https:// URL");
            return;
          }
          add.mutate();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="media-kind">Type</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as MediaKind)}>
            <SelectTrigger id="media-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(KIND_LABEL) as MediaKind[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {KIND_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="media-url">URL</Label>
          <Input id="media-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://images.unsplash.com/…" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="media-caption">Caption</Label>
          <Input id="media-caption" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Great room at dusk" />
        </div>
        <Button type="submit" disabled={add.isPending || !url}>
          {add.isPending ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />} Add
        </Button>
      </form>

      {items.length === 0 ? (
        <EmptyState icon={ImagePlusIcon} title="No media yet" description="Add at least one photo — listings can't be published without one." />
      ) : (
        <DndContext id="media-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={order} strategy={rectSortingStrategy}>
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {items.map((m, i) => (
                <Tile key={m.id} media={m} cover={i === 0} onDelete={() => del.mutate(m.id)} deleting={deleting === m.id} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <p className="text-xs text-muted-foreground">Drag tiles to arrange the gallery. The first photo is used as the cover.</p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlusIcon, Loader2Icon, PhoneIcon, PlusIcon, WrenchIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Lease, MaintenanceCategory, MaintenancePriority, MaintenanceRequest, MaintenanceStatus, Paginated } from "@/lib/api/types";
import { formatDate, formatMoney, formatRelative } from "@/lib/format";
import { CATEGORY_LABEL, MAINTENANCE_STATUS, MAINTENANCE_STATUSES, PRIORITY } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ListSkeleton } from "./bits";

const CATEGORIES = Object.keys(CATEGORY_LABEL) as MaintenanceCategory[];
const PRIORITIES = Object.keys(PRIORITY) as MaintenancePriority[];
const MAX_PHOTOS = 4;

const schema = z.object({
  lease_id: z.string().min(1, "Choose a residence"),
  title: z.string().trim().min(4, "Give the issue a short title").max(80),
  description: z.string().trim().min(10, "Describe what's happening (10+ characters)").max(2000),
  category: z.enum(CATEGORIES as [MaintenanceCategory, ...MaintenanceCategory[]]),
  priority: z.enum(PRIORITIES as [MaintenancePriority, ...MaintenancePriority[]]),
  photos: z.array(z.string()).max(MAX_PHOTOS, `Up to ${MAX_PHOTOS} photos`),
});
type Values = z.infer<typeof schema>;

/** Downscale an image file to a compact JPEG data URL (keeps request payloads small). */
async function toDataUrl(file: File, max = 1000): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

function NewRequestDialog({ leases }: { leases: Lease[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { lease_id: leases[0]?.id ?? "", title: "", description: "", category: "GENERAL", priority: "NORMAL", photos: [] },
  });
  const photos = form.watch("photos");
  const e = form.formState.errors;
  const m = useMutation({
    mutationFn: (v: Values) => api.me.createMaintenance(v),
    onSuccess: (created) => {
      qc.setQueryData<Paginated<MaintenanceRequest>>(qk.myMaintenance, (old) => (old ? { ...old, data: [created, ...old.data] } : old));
      qc.invalidateQueries({ queryKey: qk.myMaintenance });
      toast.success("Request submitted — your property manager has been notified");
      setOpen(false);
      form.reset();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const room = MAX_PHOTOS - photos.length;
    const picked = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, room);
    try {
      const urls = await Promise.all(picked.map((f) => toDataUrl(f)));
      form.setValue("photos", [...photos, ...urls], { shouldValidate: true });
    } catch {
      toast.error("Couldn't read that image");
    }
  };
  const addUrl = () => {
    try {
      const u = new URL(urlDraft.trim());
      if (photos.length >= MAX_PHOTOS) return;
      form.setValue("photos", [...photos, u.toString()], { shouldValidate: true });
      setUrlDraft("");
    } catch {
      toast.error("Enter a valid image URL");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> New request
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>New maintenance request</DialogTitle>
          <DialogDescription>For emergencies (flooding, gas, no heat in winter) also call the 24/7 line: +1 (310) 555-0199.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          {leases.length > 1 ? (
            <div className="space-y-2">
              <Label htmlFor="mr-lease">Residence</Label>
              <Select value={form.watch("lease_id")} onValueChange={(v) => form.setValue("lease_id", v, { shouldValidate: true })}>
                <SelectTrigger id="mr-lease">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {leases.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.property.name} · {l.unit.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="mr-title">Title</Label>
            <Input id="mr-title" placeholder="e.g. Dishwasher leaking" aria-invalid={!!e.title} {...form.register("title")} />
            {e.title ? <p className="text-xs text-destructive">{e.title.message}</p> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="mr-desc">Description</Label>
            <Textarea id="mr-desc" rows={4} placeholder="When did it start, where exactly, anything you've tried…" aria-invalid={!!e.description} {...form.register("description")} />
            {e.description ? <p className="text-xs text-destructive">{e.description.message}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="mr-cat">Category</Label>
              <Select value={form.watch("category")} onValueChange={(v) => form.setValue("category", v as MaintenanceCategory)}>
                <SelectTrigger id="mr-cat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CATEGORY_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="mr-pri">Priority</Label>
              <Select value={form.watch("priority")} onValueChange={(v) => form.setValue("priority", v as MaintenancePriority)}>
                <SelectTrigger id="mr-pri">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {PRIORITY[p].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              Photos <span className="font-normal text-muted-foreground">(up to {MAX_PHOTOS})</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <div key={i} className="group relative size-20 overflow-hidden rounded-md border">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local data URL previews */}
                  <img src={p} alt={`Attached photo ${i + 1}`} className="size-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      form.setValue(
                        "photos",
                        photos.filter((_, j) => j !== i),
                      )
                    }
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
                    aria-label={`Remove photo ${i + 1}`}
                  >
                    <XIcon className="size-3" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS ? (
                <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed text-xs text-muted-foreground transition-colors focus-within:outline-2 focus-within:outline-ring hover:bg-accent">
                  <ImagePlusIcon className="size-5" aria-hidden />
                  Add
                  <input type="file" accept="image/*" multiple className="sr-only" onChange={(ev) => void addPhotos(ev.target.files)} />
                </label>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Input value={urlDraft} onChange={(ev) => setUrlDraft(ev.target.value)} placeholder="…or paste an image URL" aria-label="Image URL" />
              <Button type="button" variant="outline" onClick={addUrl} disabled={!urlDraft || photos.length >= MAX_PHOTOS}>
                Add
              </Button>
            </div>
            {e.photos ? <p className="text-xs text-destructive">{e.photos.message}</p> : null}
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={m.isPending}>
              {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
              Submit request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const STEPS: MaintenanceStatus[] = MAINTENANCE_STATUSES.filter((s) => s !== "CLOSED");

export function MaintenanceView() {
  const leases = useQuery({ queryKey: qk.myLeases, queryFn: () => api.me.leases() });
  const q = useQuery({ queryKey: qk.myMaintenance, queryFn: () => api.me.maintenance() });
  const active = (leases.data?.data ?? []).filter((l) => l.status === "ACTIVE");
  const items = q.data?.data ?? [];
  return (
    <div>
      <PageHeader
        eyebrow="Renting"
        title="Maintenance"
        description="Report an issue in seconds and follow it from assignment to resolution."
        actions={active.length ? <NewRequestDialog leases={active} /> : null}
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <ListSkeleton /> : null}
      {q.data && items.length === 0 ? (
        <EmptyState
          icon={WrenchIcon}
          title={active.length ? "No requests" : "No active lease"}
          description={active.length ? "Everything working as it should? Wonderful." : "Maintenance requests are available to residents with an active lease."}
        />
      ) : null}
      <ul className="grid gap-4 lg:grid-cols-2">
        {items.map((r) => {
          const stepIdx = STEPS.indexOf(r.status === "CLOSED" ? "RESOLVED" : r.status);
          return (
            <li key={r.id}>
              <Card className="flex h-full flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      {CATEGORY_LABEL[r.category]} · {r.property.name} {r.unit.label}
                    </p>
                    <h2 className="mt-1 font-serif text-xl">{r.title}</h2>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge map={MAINTENANCE_STATUS} value={r.status} />
                    <StatusBadge map={PRIORITY} value={r.priority} />
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">{r.description}</p>
                {r.photos.length ? (
                  <div className="flex gap-2">
                    {r.photos.map((p, i) => (
                      // eslint-disable-next-line @next/next/no-img-element -- tenant uploads may be data URLs
                      <img key={i} src={p} alt={`Photo ${i + 1} for ${r.title}`} className="size-16 rounded-md border object-cover" />
                    ))}
                  </div>
                ) : null}
                <ol className="flex items-center gap-1" aria-label={`Progress: ${MAINTENANCE_STATUS[r.status].label}`}>
                  {STEPS.map((s, i) => (
                    <li key={s} className="flex flex-1 flex-col gap-1">
                      <span className={cn("h-1 rounded-full", i <= stepIdx ? "bg-gold" : "bg-muted")} />
                      <span className={cn("text-[0.65rem]", i <= stepIdx ? "text-foreground" : "text-muted-foreground")}>{MAINTENANCE_STATUS[s].label}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                  <span>
                    Opened {formatRelative(r.created_at)}
                    {r.resolved_at ? ` · resolved ${formatDate(r.resolved_at)}` : ""}
                    {r.cost_cents ? ` · ${formatMoney(r.cost_cents)}` : ""}
                  </span>
                  {r.vendor ? (
                    <span className="flex items-center gap-1">
                      <PhoneIcon className="size-3" aria-hidden /> {r.vendor.name}
                    </span>
                  ) : null}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

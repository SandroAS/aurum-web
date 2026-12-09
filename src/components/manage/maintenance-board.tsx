"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CameraIcon, ClockIcon, Loader2Icon, MoreHorizontalIcon, WrenchIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { MaintenancePriority, MaintenanceRequest, MaintenanceStatus, Paginated } from "@/lib/api/types";
import { formatDateTime, formatMoney, formatRelative } from "@/lib/format";
import { CATEGORY_LABEL, MAINTENANCE_STATUS, MAINTENANCE_STATUSES, PRIORITY } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

type Patch = Partial<Pick<MaintenanceRequest, "status" | "vendor" | "cost_cents" | "priority">>;
const PRIORITY_RANK: Record<MaintenancePriority, number> = { EMERGENCY: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
const PRIORITY_BAR: Record<MaintenancePriority, string> = { EMERGENCY: "bg-destructive", HIGH: "bg-warning", NORMAL: "bg-gold", LOW: "bg-border" };

function useUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; patch: Patch }) => api.pm.updateMaintenance(v.id, v.patch),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: qk.pmMaintenance });
      const prev = qc.getQueryData<Paginated<MaintenanceRequest>>(qk.pmMaintenance);
      qc.setQueryData<Paginated<MaintenanceRequest>>(qk.pmMaintenance, (old) => old && { ...old, data: old.data.map((m) => (m.id === v.id ? { ...m, ...v.patch } : m)) });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(qk.pmMaintenance, ctx?.prev);
      toast.error(errorMessage(e));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.pmMaintenance });
      void qc.invalidateQueries({ queryKey: qk.pmOverview });
    },
  });
}

function TicketCard({ m, onOpen, onMove, overlay }: { m: MaintenanceRequest; onOpen?: () => void; onMove?: (s: MaintenanceStatus) => void; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: overlay ? `overlay-${m.id}` : m.id, disabled: overlay });
  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      style={overlay ? undefined : { transform: CSS.Translate.toString(transform) }}
      data-testid="maintenance-card"
      className={cn(
        "group relative overflow-hidden rounded-lg border bg-card p-3 pl-4 shadow-xs transition-shadow hover:shadow-md",
        isDragging && "opacity-40",
        overlay && "rotate-1 shadow-xl",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", PRIORITY_BAR[m.priority])} aria-hidden />
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...(overlay ? {} : listeners)}
          {...(overlay ? {} : attributes)}
          onClick={onOpen}
          className="min-w-0 flex-1 cursor-grab text-left focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
          aria-label={`${m.title}, ${PRIORITY[m.priority].label} priority. Press space to pick up, or Enter to open.`}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onOpen?.();
              return;
            }
            listeners?.onKeyDown?.(e);
          }}
        >
          <p className="text-sm font-medium leading-snug">{m.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{m.property.name} · {m.unit.label}</p>
        </button>
        {onMove ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="-mr-1 -mt-1 size-7 opacity-60 group-hover:opacity-100" aria-label={`Move ${m.title}`}>
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Move to</DropdownMenuLabel>
              {MAINTENANCE_STATUSES.filter((s) => s !== m.status).map((s) => (
                <DropdownMenuItem key={s} onSelect={() => onMove(s)}>{MAINTENANCE_STATUS[s].label}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge map={PRIORITY} value={m.priority} />
        <span className="rounded-full border px-2 py-0.5 text-[0.65rem] uppercase tracking-wider text-muted-foreground">{CATEGORY_LABEL[m.category]}</span>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><ClockIcon className="size-3" />{formatRelative(m.created_at)}</span>
        <span className="truncate">{m.vendor?.name ?? m.tenant?.name ?? "—"}</span>
      </div>
      {m.photos[0] ? (
        <div className="relative mt-3 h-20 overflow-hidden rounded-md">
          <Image src={m.photos[0]} alt={`Photo for ${m.title}`} fill sizes="260px" className="object-cover" />
          {m.photos.length > 1 ? <span className="absolute bottom-1 right-1 flex items-center gap-1 rounded bg-black/60 px-1.5 text-[0.65rem] text-white"><CameraIcon className="size-3" />{m.photos.length}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function Column({ status, items, onOpen, onMove }: { status: MaintenanceStatus; items: MaintenanceRequest[]; onOpen: (m: MaintenanceRequest) => void; onMove: (m: MaintenanceRequest, s: MaintenanceStatus) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${MAINTENANCE_STATUS[status].label} (${items.length})`}
      data-testid={`maintenance-column-${status}`}
      className={cn("flex w-72 shrink-0 flex-col rounded-xl border bg-muted/40 transition-colors xl:w-auto xl:min-w-0 xl:flex-1", isOver && "border-gold bg-gold-soft/40")}
    >
      <header className="flex items-center justify-between px-3 pb-2 pt-3">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          {MAINTENANCE_STATUS[status].label}
          <span className="tabular rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">{items.length}</span>
        </h2>
      </header>
      <div className="flex min-h-40 flex-1 flex-col gap-2.5 p-2.5 pt-0">
        {items.map((m) => (
          <TicketCard key={m.id} m={m} onOpen={() => onOpen(m)} onMove={(s) => onMove(m, s)} />
        ))}
        {items.length === 0 ? <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Drop tickets here</p> : null}
      </div>
    </section>
  );
}

function TicketSheet({ m, onClose }: { m: MaintenanceRequest | null; onClose: () => void }) {
  const update = useUpdate();
  const [vendorName, setVendorName] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [cost, setCost] = useState("");
  const [priority, setPriority] = useState<MaintenancePriority>("NORMAL");
  const [status, setStatus] = useState<MaintenanceStatus>("OPEN");
  useEffect(() => {
    if (!m) return;
    setVendorName(m.vendor?.name ?? "");
    setVendorPhone(m.vendor?.phone ?? "");
    setCost(m.cost_cents !== null ? String(m.cost_cents / 100) : "");
    setPriority(m.priority);
    setStatus(m.status);
  }, [m]);
  const costNum = cost === "" ? null : Number(cost);
  const costInvalid = costNum !== null && (Number.isNaN(costNum) || costNum < 0);
  const vendorInvalid = (vendorName && !vendorPhone) || (!vendorName && vendorPhone);

  return (
    <Sheet open={!!m} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        {m ? (
          <>
            <SheetHeader>
              <SheetTitle>{m.title}</SheetTitle>
              <SheetDescription>{m.property.name} · Unit {m.unit.label} · reported by {m.tenant?.name ?? "staff"} {formatRelative(m.created_at)}</SheetDescription>
            </SheetHeader>
            <form
              className="space-y-5 px-5 pb-6"
              onSubmit={(e) => {
                e.preventDefault();
                if (costInvalid || vendorInvalid) return;
                const patch: Patch = { priority, status, cost_cents: costNum === null ? null : Math.round(costNum * 100), vendor: vendorName ? { name: vendorName, phone: vendorPhone } : null };
                if (patch.vendor && status === "OPEN") patch.status = "ASSIGNED";
                update.mutate({ id: m.id, patch }, { onSuccess: () => { toast.success("Ticket updated"); onClose(); } });
              }}
            >
              <p className="rounded-lg bg-muted/50 p-3 text-sm">{m.description}</p>
              {m.photos.length ? (
                <div className="grid grid-cols-3 gap-2">
                  {m.photos.map((p, i) => (
                    <div key={p} className="relative aspect-square overflow-hidden rounded-md">
                      <Image src={p} alt={`Photo ${i + 1} for ${m.title}`} fill sizes="140px" className="object-cover" />
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="t-status">Status</Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as MaintenanceStatus)}>
                    <SelectTrigger id="t-status"><SelectValue /></SelectTrigger>
                    <SelectContent>{MAINTENANCE_STATUSES.map((s) => <SelectItem key={s} value={s}>{MAINTENANCE_STATUS[s].label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="t-priority">Priority</Label>
                  <Select value={priority} onValueChange={(v) => setPriority(v as MaintenancePriority)}>
                    <SelectTrigger id="t-priority"><SelectValue /></SelectTrigger>
                    <SelectContent>{(Object.keys(PRIORITY) as MaintenancePriority[]).map((p) => <SelectItem key={p} value={p}>{PRIORITY[p].label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <fieldset className="space-y-3">
                <legend className="mb-1 text-sm font-medium">Vendor</legend>
                <Input aria-label="Vendor name" placeholder="Company name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} />
                <Input aria-label="Vendor phone" placeholder="Phone" type="tel" value={vendorPhone} onChange={(e) => setVendorPhone(e.target.value)} />
                {vendorInvalid ? <p className="text-xs text-destructive">Provide both vendor name and phone</p> : null}
              </fieldset>
              <div className="space-y-1.5">
                <Label htmlFor="t-cost">Cost (USD)</Label>
                <Input id="t-cost" type="number" min={0} step={1} value={cost} onChange={(e) => setCost(e.target.value)} aria-invalid={costInvalid} />
                {costInvalid ? <p className="text-xs text-destructive">Enter a positive amount</p> : m.cost_cents ? <p className="text-xs text-muted-foreground">Currently {formatMoney(m.cost_cents)} — charged to the owner statement.</p> : null}
              </div>
              <p className="text-xs text-muted-foreground">Opened {formatDateTime(m.created_at)}{m.resolved_at ? ` · resolved ${formatDateTime(m.resolved_at)}` : ""}</p>
              <Button type="submit" className="w-full" disabled={update.isPending}>{update.isPending ? <Loader2Icon className="animate-spin" /> : null} Save changes</Button>
            </form>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export function MaintenanceBoard() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: qk.pmMaintenance, queryFn: () => api.pm.maintenance() });
  const update = useUpdate();
  const [open, setOpen] = useState<MaintenanceRequest | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  const tickets = data?.data ?? [];
  const byStatus = (s: MaintenanceStatus) => tickets.filter((t) => t.status === s).sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.created_at.localeCompare(a.created_at));
  const move = (m: MaintenanceRequest, s: MaintenanceStatus) => {
    if (m.status === s) return;
    update.mutate({ id: m.id, patch: { status: s } }, { onSuccess: () => toast.success(`Moved to ${MAINTENANCE_STATUS[s].label}`) });
  };
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const t = tickets.find((x) => x.id === e.active.id);
    const to = e.over?.id as MaintenanceStatus | undefined;
    if (t && to && MAINTENANCE_STATUSES.includes(to)) move(t, to);
  };
  const active = tickets.find((t) => t.id === activeId);
  const emergencies = tickets.filter((t) => t.priority === "EMERGENCY" && !["RESOLVED", "CLOSED"].includes(t.status)).length;

  return (
    <div data-testid="maintenance-board">
      <PageHeader
        eyebrow="Operations"
        title="Maintenance board"
        description="Drag tickets between columns, or use each card's menu. Open a ticket to assign a vendor and record costs."
        actions={emergencies ? <span className="rounded-full bg-destructive/10 px-3 py-1 text-sm font-medium text-destructive">{emergencies} emergency open</span> : null}
      />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      {isLoading ? (
        <div className="flex gap-4">{MAINTENANCE_STATUSES.map((s) => <Skeleton key={s} className="h-96 flex-1 rounded-xl" />)}</div>
      ) : tickets.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed p-14 text-center"><WrenchIcon className="mx-auto mb-3 size-6 text-gold-strong" /><p className="font-serif text-xl">No maintenance requests</p></div>
      ) : (
        <DndContext sensors={sensors} onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {MAINTENANCE_STATUSES.map((s) => (
              <Column key={s} status={s} items={byStatus(s)} onOpen={setOpen} onMove={move} />
            ))}
          </div>
          <DragOverlay>{active ? <TicketCard m={active} overlay /> : null}</DragOverlay>
        </DndContext>
      )}
      <TicketSheet m={open} onClose={() => setOpen(null)} />
    </div>
  );
}

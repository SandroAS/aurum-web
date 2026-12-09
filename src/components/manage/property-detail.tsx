"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeftIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import { formatBps, formatDate, formatMoney, formatNumber, formatPercent, formatPriceShort } from "@/lib/format";
import { UNIT_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

const unitSchema = z.object({
  label: z.string().min(1, "Label required"),
  beds: z.number({ invalid_type_error: "Required" }).int().min(0),
  baths: z.number({ invalid_type_error: "Required" }).min(0),
  sqft: z.number({ invalid_type_error: "Required" }).int().min(100, "At least 100 sq ft"),
  rent: z.number({ invalid_type_error: "Required" }).min(100, "Enter monthly rent"),
});
type UnitValues = z.infer<typeof unitSchema>;

function AddUnitDialog({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const form = useForm<UnitValues>({ resolver: zodResolver(unitSchema), defaultValues: { label: "", beds: 2, baths: 2, sqft: 1500, rent: 12000 } });
  const e = form.formState.errors;
  const m = useMutation({
    mutationFn: (v: UnitValues) => api.pm.addUnit(propertyId, { label: v.label, beds: v.beds, baths: v.baths, sqft: v.sqft, rent_cents: Math.round(v.rent * 100) }),
    onSuccess: (_p, v) => {
      toast.success(`Unit ${v.label} added`);
      setOpen(false);
      form.reset();
      void qc.invalidateQueries({ queryKey: qk.pmProperties });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const fields = [
    ["label", "Unit label", "text"],
    ["beds", "Beds", "number"],
    ["baths", "Baths", "number"],
    ["sqft", "Interior sq ft", "number"],
    ["rent", "Monthly rent (USD)", "number"],
  ] as const;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><PlusIcon /> Add unit</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add unit</DialogTitle>
          <DialogDescription>New units start as vacant.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="grid grid-cols-2 gap-4" noValidate>
          {fields.map(([k, label, type]) => (
            <div key={k} className={k === "label" || k === "rent" ? "col-span-2 space-y-1.5" : "space-y-1.5"}>
              <Label htmlFor={`u-${k}`}>{label}</Label>
              <Input id={`u-${k}`} type={type} aria-invalid={!!e[k]} {...form.register(k, type === "number" ? { valueAsNumber: true } : {})} />
              {e[k] ? <p className="text-xs text-destructive">{e[k]?.message}</p> : null}
            </div>
          ))}
          <DialogFooter className="col-span-2">
            <Button type="submit" disabled={m.isPending}>{m.isPending ? <Loader2Icon className="animate-spin" /> : null} Add unit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PropertyDetail({ id }: { id: string }) {
  const property = useQuery({ queryKey: [...qk.pmProperties, id], queryFn: () => api.pm.property(id) });
  const leases = useQuery({ queryKey: qk.pmLeases, queryFn: () => api.pm.leases() });
  const p = property.data;
  if (property.error) return <ErrorState error={property.error} onRetry={() => property.refetch()} />;
  if (!p) return <Skeleton className="h-96 w-full" />;
  const occ = p.units.filter((u) => u.status === "OCCUPIED");
  const leaseFor = (unitId: string) => leases.data?.data.find((l) => l.unit.id === unitId && l.status === "ACTIVE");

  return (
    <div>
      <Link href="/manage/properties" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-3.5" /> All properties
      </Link>
      <PageHeader
        eyebrow={`${p.address.city}, ${p.address.state}`}
        title={p.name}
        description={`${p.address.line1} · Owned by ${p.owner.name} (${p.owner.email}) · ${formatBps(p.management_fee_bps)} management fee`}
        actions={<AddUnitDialog propertyId={p.id} />}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Units" value={p.units.length} hint={`${formatNumber(p.units.reduce((s, u) => s + (u.sqft ?? 0), 0))} sq ft`} />
        <StatCard label="Occupancy" value={formatPercent(p.units.length ? occ.length / p.units.length : 0)} hint={`${occ.length} leased`} />
        <StatCard label="Rent roll" value={formatPriceShort(occ.reduce((s, u) => s + u.rent_cents, 0))} hint="per month" />
      </div>
      <Card className="mt-6 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Unit</TableHead>
              <TableHead>Layout</TableHead>
              <TableHead className="text-right">Sq ft</TableHead>
              <TableHead className="text-right">Rent</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Tenant</TableHead>
              <TableHead>Lease ends</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {p.units.map((u) => {
              const l = leaseFor(u.id);
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.label}</TableCell>
                  <TableCell className="text-muted-foreground">{u.beds} bd · {u.baths} ba</TableCell>
                  <TableCell className="tabular text-right">{formatNumber(u.sqft)}</TableCell>
                  <TableCell className="tabular text-right font-medium">{formatMoney(u.rent_cents)}</TableCell>
                  <TableCell><StatusBadge map={UNIT_STATUS} value={u.status} /></TableCell>
                  <TableCell>{l?.tenant.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="text-muted-foreground">{l ? formatDate(l.end_date) : "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

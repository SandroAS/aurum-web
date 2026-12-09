"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRoundIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import { formatDate, formatMoney } from "@/lib/format";
import { LEASE_STATUS, UNIT_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

const schema = z
  .object({
    unit_id: z.string().min(1, "Choose a unit"),
    tenant_email: z.string().email("Enter the tenant's email"),
    start_date: z.string().min(1, "Start date required"),
    end_date: z.string().min(1, "End date required"),
    rent: z.number({ invalid_type_error: "Enter rent" }).min(100),
    deposit: z.number({ invalid_type_error: "Enter deposit" }).min(0),
    due_day: z.number({ invalid_type_error: "1–28" }).int().min(1, "1–28").max(28, "1–28"),
  })
  .refine((v) => v.end_date > v.start_date, { path: ["end_date"], message: "End must be after start" });
type Values = z.infer<typeof schema>;

function NewLeaseDialog() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const properties = useQuery({ queryKey: qk.pmProperties, queryFn: () => api.pm.properties(), enabled: open });
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { unit_id: "", tenant_email: "", start_date: today, end_date: nextYear, rent: 0, deposit: 0, due_day: 1 } });
  const e = form.formState.errors;
  const m = useMutation({
    mutationFn: (v: Values) =>
      api.pm.createLease({ unit_id: v.unit_id, tenant_email: v.tenant_email, start_date: v.start_date, end_date: v.end_date, rent_cents: Math.round(v.rent * 100), deposit_cents: Math.round(v.deposit * 100), due_day: v.due_day }),
    onSuccess: () => {
      toast.success("Draft lease created", { description: "Activate it once the tenant has signed." });
      setOpen(false);
      form.reset();
      void qc.invalidateQueries({ queryKey: qk.pmLeases });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><PlusIcon /> New lease</Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>New lease</DialogTitle>
          <DialogDescription>Creates a draft lease; the tenant gets portal access when it&apos;s activated.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="l-unit">Unit</Label>
            <Select
              value={form.watch("unit_id")}
              onValueChange={(v) => {
                form.setValue("unit_id", v, { shouldValidate: form.formState.isSubmitted });
                const u = properties.data?.data.flatMap((p) => p.units).find((x) => x.id === v);
                if (u) {
                  form.setValue("rent", u.rent_cents / 100);
                  form.setValue("deposit", (u.rent_cents * 2) / 100);
                }
              }}
            >
              <SelectTrigger id="l-unit" aria-invalid={!!e.unit_id}>
                <SelectValue placeholder={properties.isLoading ? "Loading units…" : "Choose a unit"} />
              </SelectTrigger>
              <SelectContent>
                {properties.data?.data.map((p) => (
                  <SelectGroup key={p.id}>
                    <SelectPrimitive.Label className="px-2.5 pb-1 pt-2 text-[0.65rem] uppercase tracking-wider text-muted-foreground">{p.name}</SelectPrimitive.Label>
                    {p.units.map((u) => (
                      <SelectItem key={u.id} value={u.id} disabled={u.status === "OCCUPIED"}>
                        {u.label} · {formatMoney(u.rent_cents)}/mo · {UNIT_STATUS[u.status].label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            {e.unit_id ? <p className="text-xs text-destructive">{e.unit_id.message}</p> : null}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="l-email">Tenant email</Label>
            <Input id="l-email" type="email" aria-invalid={!!e.tenant_email} {...form.register("tenant_email")} />
            {e.tenant_email ? <p className="text-xs text-destructive">{e.tenant_email.message}</p> : null}
          </div>
          {(
            [
              ["start_date", "Start", "date"],
              ["end_date", "End", "date"],
              ["rent", "Monthly rent (USD)", "number"],
              ["deposit", "Security deposit (USD)", "number"],
              ["due_day", "Rent due day", "number"],
            ] as const
          ).map(([k, label, type]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`l-${k}`}>{label}</Label>
              <Input id={`l-${k}`} type={type} aria-invalid={!!e[k]} {...form.register(k, type === "number" ? { valueAsNumber: true } : {})} />
              {e[k] ? <p className="text-xs text-destructive">{e[k]?.message}</p> : null}
            </div>
          ))}
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={m.isPending}>{m.isPending ? <Loader2Icon className="animate-spin" /> : null} Create draft</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LeasesTable() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: qk.pmLeases, queryFn: () => api.pm.leases() });
  const action = useMutation({
    mutationFn: (v: { id: string; kind: "activate" | "end" }) => (v.kind === "activate" ? api.pm.activateLease(v.id) : api.pm.endLease(v.id)),
    onSuccess: (l) => {
      toast.success(l.status === "ACTIVE" ? `Lease activated for ${l.tenant.name}` : `Lease ended for unit ${l.unit.label}`);
      void qc.invalidateQueries({ queryKey: qk.pmLeases });
      void qc.invalidateQueries({ queryKey: qk.pmProperties });
      void qc.invalidateQueries({ queryKey: qk.pmOverview });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const leases = [...(data?.data ?? [])].sort((a, b) => ["DRAFT", "ACTIVE", "ENDED"].indexOf(a.status) - ["DRAFT", "ACTIVE", "ENDED"].indexOf(b.status));
  return (
    <div>
      <PageHeader eyebrow="Tenancy" title="Leases" description="Draft, active and ended leases across the portfolio." actions={<NewLeaseDialog />} />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : leases.length === 0 ? (
          <EmptyState icon={KeyRoundIcon} title="No leases" className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tenant</TableHead>
                <TableHead>Property · unit</TableHead>
                <TableHead>Term</TableHead>
                <TableHead className="text-right">Rent · deposit</TableHead>
                <TableHead>Autopay</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leases.map((l) => {
                const busy = action.isPending && action.variables?.id === l.id;
                return (
                  <TableRow key={l.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={l.tenant.name} src={l.tenant.avatar_url} className="size-8" />
                        <div>
                          <p className="font-medium">{l.tenant.name}</p>
                          <p className="text-xs text-muted-foreground">{l.tenant.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{l.property.name} · <span className="font-medium">{l.unit.label}</span></TableCell>
                    <TableCell>
                      <p className="text-muted-foreground">{formatDate(l.start_date, "MMM d, yy")} – {formatDate(l.end_date, "MMM d, yy")}</p>
                      <p className="text-xs text-muted-foreground">Due on day {l.due_day}</p>
                    </TableCell>
                    <TableCell className="tabular text-right">
                      <p className="font-medium">{formatMoney(l.rent_cents)}</p>
                      <p className="text-xs text-muted-foreground">{formatMoney(l.deposit_cents)} deposit</p>
                    </TableCell>
                    <TableCell>{l.autopay ? <Badge variant="success">On</Badge> : <Badge variant="outline">Off</Badge>}</TableCell>
                    <TableCell><StatusBadge map={LEASE_STATUS} value={l.status} /></TableCell>
                    <TableCell className="text-right">
                      {l.status === "DRAFT" ? (
                        <Button size="sm" variant="gold" disabled={busy} onClick={() => action.mutate({ id: l.id, kind: "activate" })}>
                          {busy ? <Loader2Icon className="animate-spin" /> : null} Activate
                        </Button>
                      ) : l.status === "ACTIVE" ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (window.confirm(`End the lease for ${l.tenant.name}? The unit becomes vacant.`)) action.mutate({ id: l.id, kind: "end" }); }}>
                          {busy ? <Loader2Icon className="animate-spin" /> : null} End
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

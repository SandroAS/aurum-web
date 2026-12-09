"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2Icon, Loader2Icon, MapPinIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import { formatBps, formatPriceShort } from "@/lib/format";
import { qk } from "@/lib/query-keys";

const schema = z.object({
  name: z.string().min(2, "Name the property"),
  line1: z.string().min(3, "Street address required"),
  city: z.string().min(2, "City required"),
  state: z.string().length(2, "Use the 2-letter state code"),
  zip: z.string().regex(/^\d{5}$/, "5-digit ZIP"),
  neighborhood: z.string().optional(),
  lat: z.number({ invalid_type_error: "Latitude required" }).min(-90).max(90),
  lng: z.number({ invalid_type_error: "Longitude required" }).min(-180).max(180),
  owner_name: z.string().min(2, "Owner name required"),
  owner_email: z.string().email("Valid owner email required"),
  fee_pct: z.number({ invalid_type_error: "Enter a percentage" }).min(0).max(30, "Fees above 30% are not allowed"),
});
type Values = z.infer<typeof schema>;

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function AddPropertyDialog() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", line1: "", city: "", state: "CA", zip: "", neighborhood: "", lat: Number.NaN, lng: Number.NaN, owner_name: "", owner_email: "", fee_pct: 8 } });
  const e = form.formState.errors;
  const m = useMutation({
    mutationFn: (v: Values) =>
      api.pm.createProperty({
        name: v.name,
        owner: { name: v.owner_name, email: v.owner_email },
        address: { line1: v.line1, city: v.city, state: v.state.toUpperCase(), zip: v.zip, country: "US", neighborhood: v.neighborhood || v.city },
        location: { lat: v.lat, lng: v.lng },
        management_fee_bps: Math.round(v.fee_pct * 100),
      }),
    onSuccess: (p) => {
      toast.success(`${p.name} added`);
      setOpen(false);
      form.reset();
      void qc.invalidateQueries({ queryKey: qk.pmProperties });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><PlusIcon /> Add property</Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a managed property</DialogTitle>
          <DialogDescription>Units can be added once the property exists.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
          <div className="sm:col-span-2"><Field id="p-name" label="Property name" error={e.name?.message}><Input id="p-name" {...form.register("name")} /></Field></div>
          <div className="sm:col-span-2"><Field id="p-line1" label="Street address" error={e.line1?.message}><Input id="p-line1" {...form.register("line1")} /></Field></div>
          <Field id="p-city" label="City" error={e.city?.message}><Input id="p-city" {...form.register("city")} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="p-state" label="State" error={e.state?.message}><Input id="p-state" maxLength={2} {...form.register("state")} /></Field>
            <Field id="p-zip" label="ZIP" error={e.zip?.message}><Input id="p-zip" inputMode="numeric" {...form.register("zip")} /></Field>
          </div>
          <Field id="p-hood" label="Neighborhood"><Input id="p-hood" {...form.register("neighborhood")} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="p-lat" label="Latitude" error={e.lat?.message}><Input id="p-lat" type="number" step="any" {...form.register("lat", { valueAsNumber: true })} /></Field>
            <Field id="p-lng" label="Longitude" error={e.lng?.message}><Input id="p-lng" type="number" step="any" {...form.register("lng", { valueAsNumber: true })} /></Field>
          </div>
          <Field id="p-owner" label="Owner" error={e.owner_name?.message}><Input id="p-owner" {...form.register("owner_name")} /></Field>
          <Field id="p-owner-email" label="Owner email" error={e.owner_email?.message}><Input id="p-owner-email" type="email" {...form.register("owner_email")} /></Field>
          <Field id="p-fee" label="Management fee (%)" error={e.fee_pct?.message}><Input id="p-fee" type="number" step={0.5} {...form.register("fee_pct", { valueAsNumber: true })} /></Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending ? <Loader2Icon className="animate-spin" /> : null} Add property</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PropertiesGrid() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: qk.pmProperties, queryFn: () => api.pm.properties() });
  const props = data?.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Portfolio" title="Properties" description="Buildings and residences under management, with owner and fee terms." actions={<AddPropertyDialog />} />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      {isLoading ? (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-80 rounded-xl" />)}</div>
      ) : props.length === 0 ? (
        <EmptyState icon={Building2Icon} title="No properties yet" description="Add your first managed property to start leasing units." />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {props.map((p) => {
            const occ = p.units.filter((u) => u.status === "OCCUPIED").length;
            const roll = p.units.filter((u) => u.status === "OCCUPIED").reduce((s, u) => s + u.rent_cents, 0);
            return (
              <Link key={p.id} href={`/manage/properties/${p.id}`} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                <Card className="overflow-hidden transition-shadow group-hover:shadow-lg">
                  <div className="relative aspect-[16/9] bg-muted">
                    {p.cover_url ? (
                      <Image src={p.cover_url} alt={p.name} fill sizes="(min-width: 1280px) 30vw, (min-width: 768px) 45vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground"><Building2Icon className="size-8" /></div>
                    )}
                  </div>
                  <div className="space-y-3 p-5">
                    <div>
                      <h2 className="font-serif text-xl">{p.name}</h2>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPinIcon className="size-3" />{p.address.line1}, {p.address.city}, {p.address.state}</p>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs"><span className="text-muted-foreground">Occupancy</span><span className="tabular font-medium">{occ}/{p.units.length} units</span></div>
                      <Progress value={p.units.length ? (occ / p.units.length) * 100 : 0} />
                    </div>
                    <dl className="grid grid-cols-3 gap-2 border-t pt-3 text-xs">
                      <div><dt className="text-muted-foreground">Owner</dt><dd className="truncate font-medium">{p.owner.name}</dd></div>
                      <div><dt className="text-muted-foreground">Fee</dt><dd className="tabular font-medium">{formatBps(p.management_fee_bps)}</dd></div>
                      <div><dt className="text-muted-foreground">Rent roll</dt><dd className="tabular font-medium">{formatPriceShort(roll)}</dd></div>
                    </dl>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

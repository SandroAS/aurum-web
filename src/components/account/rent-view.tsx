"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon, RepeatIcon, WrenchIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { PaymentStep } from "@/components/payments/payment-step";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Lease, Paginated, RentInvoice } from "@/lib/api/types";
import { formatDate, formatMoney, formatPeriod, formatRelative } from "@/lib/format";
import { INVOICE_STATUS, LEASE_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { ListSkeleton } from "./bits";

function LeaseCard({ lease }: { lease: Lease }) {
  const qc = useQueryClient();
  const autopay = useMutation({
    mutationFn: (v: boolean) => api.me.setAutopay(lease.id, v),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: qk.myLeases });
      const prev = qc.getQueryData<Paginated<Lease>>(qk.myLeases);
      qc.setQueryData<Paginated<Lease>>(qk.myLeases, (old) => (old ? { ...old, data: old.data.map((l) => (l.id === lease.id ? { ...l, autopay: v } : l)) } : old));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(qk.myLeases, ctx?.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: (l) => toast.success(l.autopay ? `Autopay on — rent drafts on day ${l.due_day}` : "Autopay turned off"),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.myLeases }),
  });
  const total = new Date(lease.end_date).getTime() - new Date(lease.start_date).getTime();
  // Whole percent keeps server and client renders identical (no hydration drift).
  const elapsed = Math.round(Math.min(1, Math.max(0, (Date.now() - new Date(lease.start_date).getTime()) / total)) * 100) / 100;
  return (
    <Card className="overflow-hidden">
      <div className="grid md:grid-cols-[minmax(0,1fr)_1.3fr]">
        <div className="relative min-h-52 bg-muted">
          {lease.property.cover_url ? <Image src={lease.property.cover_url} alt={lease.property.name} fill sizes="(min-width:768px) 40vw, 100vw" className="object-cover" /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-4 left-5 text-white">
            <p className="text-xs uppercase tracking-[0.2em] opacity-80">Unit {lease.unit.label}</p>
            <p className="font-serif text-2xl">{lease.property.name}</p>
          </div>
        </div>
        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Your lease</p>
            <StatusBadge map={LEASE_STATUS} value={lease.status} />
          </div>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Monthly rent</dt>
              <dd className="tabular font-serif text-xl">{formatMoney(lease.rent_cents)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Deposit held</dt>
              <dd className="tabular font-medium">{formatMoney(lease.deposit_cents)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Due</dt>
              <dd className="font-medium">Day {lease.due_day} of each month</dd>
            </div>
            {lease.unit.beds ? (
              <div>
                <dt className="text-xs text-muted-foreground">Residence</dt>
                <dd className="font-medium">
                  {lease.unit.beds} bd · {lease.unit.baths} ba{lease.unit.sqft ? ` · ${lease.unit.sqft.toLocaleString("en-US")} sq ft` : ""}
                </dd>
              </div>
            ) : null}
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Term</dt>
              <dd className="font-medium">
                {formatDate(lease.start_date)} – {formatDate(lease.end_date)}
              </dd>
            </div>
          </dl>
          <div>
            <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
              <span>{Math.round(elapsed * 100)}% of term</span>
              <span>Ends {formatRelative(lease.end_date)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-gold" style={{ width: `${elapsed * 100}%` }} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <Label htmlFor={`autopay-${lease.id}`} className="flex flex-col items-start gap-1 font-normal">
              <span className="flex items-center gap-2 font-medium">
                <RepeatIcon className="size-4 text-gold-strong" aria-hidden /> Autopay
              </span>
              <span className="text-xs text-muted-foreground">Automatically pay rent from your bank on the due date.</span>
            </Label>
            <Switch id={`autopay-${lease.id}`} checked={lease.autopay} onCheckedChange={(v) => autopay.mutate(v)} disabled={autopay.isPending} />
          </div>
        </div>
      </div>
    </Card>
  );
}

export function RentView() {
  const qc = useQueryClient();
  const leases = useQuery({ queryKey: qk.myLeases, queryFn: () => api.me.leases() });
  const invoices = useQuery({
    queryKey: qk.myInvoices,
    queryFn: () => api.me.rentInvoices(),
    refetchInterval: (q) => (q.state.data?.data.some((i) => i.status === "PROCESSING") ? 1500 : false),
  });
  const [payingId, setPayingId] = useState<string | null>(null);
  const paying = invoices.data?.data.find((i) => i.id === payingId);
  const list = leases.data?.data ?? [];
  const rows = invoices.data?.data ?? [];
  const due = rows.filter((i) => ["OPEN", "OVERDUE"].includes(i.status));
  const balance = due.reduce((s, i) => s + i.amount_cents + i.late_fee_cents, 0);
  const paidYtd = rows.filter((i) => i.status === "PAID" && i.period.startsWith(String(new Date().getFullYear()))).reduce((s, i) => s + i.amount_cents, 0);

  const markProcessing = (inv: RentInvoice) =>
    qc.setQueryData<Paginated<RentInvoice>>(qk.myInvoices, (old) => (old ? { ...old, data: old.data.map((i) => (i.id === inv.id ? { ...i, status: "PROCESSING" } : i)) } : old));

  return (
    <div data-testid="rent-page" className="space-y-8">
      <PageHeader
        eyebrow="Renting"
        title="Lease & rent"
        description="Pay rent, manage autopay and keep every receipt in one place."
        actions={
          <Button asChild variant="outline">
            <Link href="/account/maintenance">
              <WrenchIcon /> Request maintenance
            </Link>
          </Button>
        }
      />
      {leases.isError ? <ErrorState error={leases.error} onRetry={() => leases.refetch()} /> : null}
      {leases.isPending ? <ListSkeleton rows={2} /> : null}
      {leases.data && list.length === 0 ? (
        <EmptyState icon={KeyRoundIcon} title="No active lease" description="When you lease a residence managed by Aurum Residential, your lease, rent and maintenance live here." />
      ) : null}

      {list.length ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground">Balance due</p>
              <p className="tabular mt-3 font-serif text-3xl">{formatMoney(balance)}</p>
              <p className="mt-2 text-xs text-muted-foreground">{due.length ? `${due.length} open invoice${due.length > 1 ? "s" : ""}` : "Nothing due — thank you"}</p>
            </Card>
            <Card className="p-5">
              <p className="text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground">Paid this year</p>
              <p className="tabular mt-3 font-serif text-3xl">{formatMoney(paidYtd)}</p>
              <p className="mt-2 text-xs text-muted-foreground">Receipts available below</p>
            </Card>
            <Card className="p-5">
              <p className="text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground">Next due date</p>
              <p className="mt-3 font-serif text-3xl">{due[0] ? formatDate(due[0].due_date, "MMM d") : "—"}</p>
              <p className="mt-2 text-xs text-muted-foreground">{list[0]?.autopay ? "Autopay is on" : "Autopay is off"}</p>
            </Card>
          </div>
          {list.map((l) => (
            <LeaseCard key={l.id} lease={l} />
          ))}
        </>
      ) : null}

      {list.length ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Rent invoices</CardTitle>
          </CardHeader>
          <CardContent className="px-2 sm:px-5">
            {invoices.isError ? <ErrorState error={invoices.error} onRetry={() => invoices.refetch()} /> : null}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Late fee</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Due</TableHead>
                  <TableHead className="hidden md:table-cell">Paid</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-medium">{formatPeriod(i.period, "MMMM yyyy")}</TableCell>
                    <TableCell className="tabular text-right">{formatMoney(i.amount_cents)}</TableCell>
                    <TableCell className="tabular hidden text-right sm:table-cell">{i.late_fee_cents ? formatMoney(i.late_fee_cents) : "—"}</TableCell>
                    <TableCell>
                      <StatusBadge map={INVOICE_STATUS} value={i.status} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{formatDate(i.due_date)}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{formatDate(i.paid_at)}</TableCell>
                    <TableCell className="text-right">
                      {["OPEN", "OVERDUE"].includes(i.status) ? (
                        <Button size="sm" variant={i.status === "OVERDUE" ? "destructive" : "gold"} onClick={() => setPayingId(i.id)}>
                          Pay {formatMoney(i.amount_cents + i.late_fee_cents)}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={!!payingId} onOpenChange={(o) => !o && setPayingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay rent</DialogTitle>
            <DialogDescription>
              {paying ? `${formatPeriod(paying.period, "MMMM yyyy")} · ${paying.property?.name ?? "Your residence"}${paying.unit ? ` · Unit ${paying.unit.label}` : ""}` : ""}
            </DialogDescription>
          </DialogHeader>
          {paying ? (
            <PaymentStep
              amountCents={paying.amount_cents + paying.late_fee_cents}
              title={paying.late_fee_cents ? "Rent + late fee" : "Monthly rent"}
              description={`Due ${formatDate(paying.due_date)}`}
              status={paying.status}
              doneStatuses={["PAID"]}
              start={(key) => api.me.payRent(paying.id, key)}
              onStarted={() => {
                markProcessing(paying);
                qc.invalidateQueries({ queryKey: qk.myInvoices });
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

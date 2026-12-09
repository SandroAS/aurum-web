"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileStackIcon, Loader2Icon, ReceiptIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { RentInvoiceStatus } from "@/lib/api/types";
import { formatDate, formatMoney, formatPeriod, formatPriceShort } from "@/lib/format";
import { INVOICE_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

const STATUSES: RentInvoiceStatus[] = ["OPEN", "PROCESSING", "PAID", "OVERDUE", "VOID"];

function GenerateDialog({ periods }: { periods: string[] }) {
  const [open, setOpen] = useState(false);
  const next = useMemo(() => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 7);
  }, []);
  const [period, setPeriod] = useState(next);
  const [result, setResult] = useState<{ created: number; skipped: number; period: string } | null>(null);
  const qc = useQueryClient();
  const valid = /^\d{4}-\d{2}$/.test(period);
  const m = useMutation({
    mutationFn: () => api.pm.generateInvoices(period),
    onSuccess: (r) => {
      setResult(r);
      toast.success(`${r.created} invoice${r.created === 1 ? "" : "s"} generated for ${formatPeriod(r.period)}`);
      void qc.invalidateQueries({ queryKey: ["pm", "invoices"] });
      void qc.invalidateQueries({ queryKey: qk.pmOverview });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setResult(null); }}>
      <DialogTrigger asChild>
        <Button><FileStackIcon /> Generate invoices</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate rent invoices</DialogTitle>
          <DialogDescription>
            Creates one invoice per active lease for the period. Safe to run repeatedly — it&apos;s idempotent per lease + period, so existing invoices are skipped. The same job also runs automatically each month.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) m.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="gen-period">Period</Label>
            <Input id="gen-period" type="month" value={period} onChange={(e) => { setPeriod(e.target.value); setResult(null); }} aria-invalid={!valid} />
            {periods.includes(period) ? <p className="text-xs text-muted-foreground">Invoices already exist for this period — only missing ones will be created.</p> : null}
          </div>
          {result ? (
            <div role="status" className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-4 text-center">
              <div><p className="font-serif text-3xl tabular">{result.created}</p><p className="text-xs text-muted-foreground">created</p></div>
              <div><p className="font-serif text-3xl tabular">{result.skipped}</p><p className="text-xs text-muted-foreground">skipped (already invoiced)</p></div>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={!valid || m.isPending}>{m.isPending ? <Loader2Icon className="animate-spin" /> : null} {result ? "Run again" : "Generate"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InvoicesTable() {
  const [status, setStatus] = useState<string>("all");
  const [period, setPeriod] = useState<string>("all");
  const query = { status: status === "all" ? undefined : (status as RentInvoiceStatus), period: period === "all" ? undefined : period };
  const all = useQuery({ queryKey: qk.pmInvoices({}), queryFn: () => api.pm.invoices({}) });
  const filtered = useQuery({ queryKey: qk.pmInvoices(query), queryFn: () => api.pm.invoices(query) });
  const periods = useMemo(() => [...new Set((all.data?.data ?? []).map((i) => i.period))].sort().reverse(), [all.data]);
  const rows = filtered.data?.data ?? [];
  const sum = (s?: RentInvoiceStatus) => rows.filter((r) => !s || r.status === s).reduce((t, r) => t + r.amount_cents + r.late_fee_cents, 0);

  return (
    <div>
      <PageHeader eyebrow="Receivables" title="Rent invoices" description="Billing and collection status for every lease." actions={<GenerateDialog periods={periods} />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Billed" value={formatPriceShort(sum())} hint={`${rows.length} invoices`} />
        <StatCard label="Collected" value={formatPriceShort(sum("PAID"))} hint="paid" />
        <StatCard label="Outstanding" value={formatPriceShort(sum("OPEN") + sum("PROCESSING"))} hint="open + processing" />
        <StatCard label="Overdue" value={formatPriceShort(sum("OVERDUE"))} hint="incl. late fees" />
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s}>{INVOICE_STATUS[s].label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-44" aria-label="Filter by period"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All periods</SelectItem>
            {periods.map((p) => <SelectItem key={p} value={p}>{formatPeriod(p, "MMMM yyyy")}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {filtered.error ? <div className="mt-4"><ErrorState error={filtered.error} onRetry={() => filtered.refetch()} /></div> : null}
      <Card className="mt-4 overflow-hidden">
        {filtered.isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={ReceiptIcon} title="No invoices match" description="Try a different status or period." className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Property · unit</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="text-right">Rent</TableHead>
                <TableHead className="text-right">Late fee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Paid</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{formatPeriod(r.period)}</TableCell>
                  <TableCell>{r.tenant?.name ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{r.property?.name} · {r.unit?.label}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(r.due_date, "MMM d")}</TableCell>
                  <TableCell className="tabular text-right font-medium">{formatMoney(r.amount_cents)}</TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">{r.late_fee_cents ? formatMoney(r.late_fee_cents) : "—"}</TableCell>
                  <TableCell><StatusBadge map={INVOICE_STATUS} value={r.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{r.paid_at ? formatDate(r.paid_at, "MMM d") : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

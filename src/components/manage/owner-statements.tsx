"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileTextIcon, PrinterIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import { formatBps, formatDate, formatMoney, formatPeriod } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

/** Last 6 closed months (YYYY-MM), newest first. */
function recentPeriods(n = 6) {
  const d = new Date();
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1 - i, 1));
    return x.toISOString().slice(0, 7);
  });
}

export function OwnerStatements() {
  const properties = useQuery({ queryKey: qk.pmProperties, queryFn: () => api.pm.properties() });
  const periods = useMemo(() => recentPeriods(), []);
  const [propertyId, setPropertyId] = useState<string>("");
  const [period, setPeriod] = useState<string>(periods[0]!);
  useEffect(() => {
    if (!propertyId && properties.data?.data[0]) setPropertyId(properties.data.data[0].id);
  }, [properties.data, propertyId]);
  const q = { property_id: propertyId, period };
  const statement = useQuery({ queryKey: qk.ownerStatements(q), queryFn: () => api.pm.ownerStatement(q), enabled: !!propertyId });
  const s = statement.data;
  const property = properties.data?.data.find((p) => p.id === propertyId);

  return (
    <div>
      <PageHeader
        eyebrow="Owner reporting"
        title="Owner statements"
        description="Rent collected, fees and expenses, and the net distribution to the owner."
        className="print:hidden"
        actions={
          <>
            <Select value={propertyId} onValueChange={setPropertyId}>
              <SelectTrigger className="w-52" aria-label="Property"><SelectValue placeholder="Property" /></SelectTrigger>
              <SelectContent>{properties.data?.data.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-40" aria-label="Period"><SelectValue /></SelectTrigger>
              <SelectContent>{periods.map((p) => <SelectItem key={p} value={p}>{formatPeriod(p, "MMMM yyyy")}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" onClick={() => window.print()} disabled={!s}><PrinterIcon /> Print</Button>
          </>
        }
      />
      {statement.error ? <ErrorState error={statement.error} onRetry={() => statement.refetch()} /> : null}
      {statement.isLoading || properties.isLoading ? (
        <Skeleton className="mx-auto h-[640px] max-w-3xl rounded-xl" />
      ) : !s ? (
        <EmptyState icon={FileTextIcon} title="No statement" description="Choose a property and period." />
      ) : (
        <Card className="mx-auto max-w-3xl p-8 shadow-lg sm:p-12 print:max-w-none print:border-0 print:p-0 print:shadow-none">
          <article aria-label={`Owner statement for ${property?.name ?? "property"}, ${formatPeriod(s.period, "MMMM yyyy")}`}>
            <header className="flex flex-col gap-6 border-b pb-8 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <Logo subtitle="Residential" />
                <p className="mt-4 text-xs text-muted-foreground">Aurum Residential · Property Management<br />9465 Wilshire Blvd, Beverly Hills, CA 90212</p>
              </div>
              <div className="sm:text-right">
                <p className="eyebrow">Owner statement</p>
                <p className="mt-2 font-serif text-2xl">{formatPeriod(s.period, "MMMM yyyy")}</p>
                <p className="mt-1 text-xs text-muted-foreground">Issued {formatDate(new Date())}</p>
              </div>
            </header>
            <section className="grid gap-6 border-b py-6 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Owner</p>
                <p className="mt-1 font-medium">{property?.owner.name}</p>
                <p className="text-muted-foreground">{property?.owner.email}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Property</p>
                <p className="mt-1 font-medium">{property?.name}</p>
                <p className="text-muted-foreground">{property ? `${property.address.line1}, ${property.address.city}, ${property.address.state}` : ""}</p>
              </div>
            </section>
            <section className="grid grid-cols-2 gap-4 py-6 sm:grid-cols-4">
              {[
                ["Rent collected", s.rent_collected_cents],
                [`Management fee${property ? ` (${formatBps(property.management_fee_bps)})` : ""}`, -s.management_fee_cents],
                ["Maintenance", -s.maintenance_cents],
                ["Net to owner", s.net_to_owner_cents],
              ].map(([label, v], i) => (
                <div key={String(label)} className={cn("rounded-lg border p-4", i === 3 && "border-gold bg-gold-soft/40")}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className={cn("tabular mt-1 font-serif text-xl", i === 3 && "text-2xl")}>{formatMoney(Number(v))}</p>
                </div>
              ))}
            </section>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[0.7rem] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Description</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {s.lines.length === 0 ? (
                  <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">No activity in this period.</td></tr>
                ) : (
                  s.lines.map((l, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="tabular py-2.5 text-muted-foreground">{formatDate(l.date, "MMM d")}</td>
                      <td className="py-2.5">{l.memo ?? l.kind.replace(/_/g, " ").toLowerCase()}</td>
                      <td className={cn("tabular py-2.5 text-right", l.amount_cents < 0 && "text-muted-foreground")}>{formatMoney(l.amount_cents)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-foreground">
                  <td colSpan={2} className="py-3 font-medium">Net distribution</td>
                  <td className="tabular py-3 text-right font-serif text-xl">{formatMoney(s.net_to_owner_cents)}</td>
                </tr>
              </tfoot>
            </table>
            <p className="mt-8 text-xs text-muted-foreground">Amounts are derived from the double-entry ledger (rent receivable → owner payable / PM fee revenue). Distribution is scheduled for the 10th of the following month.</p>
          </article>
        </Card>
      )}
    </div>
  );
}

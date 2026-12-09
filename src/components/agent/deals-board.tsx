"use client";

import Image from "next/image";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2Icon, FileCheck2Icon, FileIcon, FilePlusIcon, FileSignatureIcon, GavelIcon, Loader2Icon, MoreHorizontalIcon } from "lucide-react";
import { MilestoneStepper } from "@/components/deals/milestone-stepper";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { CommissionSplit, Deal, MilestoneKey, MilestoneStatus, Paginated } from "@/lib/api/types";
import { formatBps, formatDate, formatMoney, formatPriceShort } from "@/lib/format";
import { DEAL_STATUS, EARNEST_STATUS, MILESTONE_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

const DOC_KINDS = ["PURCHASE_AGREEMENT", "DISCLOSURE", "ADDENDUM", "INSPECTION", "APPRAISAL", "TITLE", "ESCROW", "OTHER"];

function useDealUpdate() {
  const qc = useQueryClient();
  return (d: Deal) => {
    qc.setQueryData<Paginated<Deal>>(qk.agentDeals, (old) => (old ? { ...old, data: old.data.map((x) => (x.id === d.id ? d : x)) } : old));
    void qc.invalidateQueries({ queryKey: qk.agentDeals });
  };
}

function AddDocumentDialog({ deal }: { deal: Deal }) {
  const update = useDealUpdate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("DISCLOSURE");
  const [url, setUrl] = useState("");
  const m = useMutation({
    mutationFn: () => api.deals.addDocument(deal.id, { name: name.trim(), kind, url: url.trim() || "#" }),
    onSuccess: (d) => {
      update(d);
      toast.success("Document added — the buyer can now review and sign it");
      setOpen(false);
      setName("");
      setUrl("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <FilePlusIcon /> Add document
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a document</DialogTitle>
          <DialogDescription>Shared with the buyer in their deal room for e-signature.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length < 3) {
              toast.error("Give the document a name");
              return;
            }
            m.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="doc-name">Name</Label>
            <Input id="doc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Natural Hazard Disclosure" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="doc-kind">Kind</Label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger id="doc-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOC_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k.replace(/_/g, " ").toLowerCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="doc-url">File URL</Label>
            <Input id="doc-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (optional in demo)" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={m.isPending}>
              {m.isPending ? <Loader2Icon className="animate-spin" /> : null} Add document
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CloseDealDialog({ deal }: { deal: Deal }) {
  const update = useDealUpdate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(String(deal.price_cents / 100));
  const finalCents = Math.round(Number(price) * 100);
  const gross = Math.round((finalCents * deal.commission.rate_bps) / 10000);
  const m = useMutation({
    mutationFn: () => api.deals.close(deal.id, finalCents),
    onSuccess: (d) => {
      update(d);
      void qc.invalidateQueries({ queryKey: ["agent", "listings"] });
      void qc.invalidateQueries({ queryKey: qk.agentDashboard });
      toast.success("Deal closed · commission posted to the ledger");
      setOpen(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="gold">
          <GavelIcon /> Close deal
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Close {deal.listing.title}</DialogTitle>
          <DialogDescription>
            Records the sale, marks the listing sold and posts the commission as a balanced double-entry transaction to the brokerage ledger.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="final-price">Final sale price (USD)</Label>
          <Input id="final-price" type="number" step={1000} value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <dt className="text-muted-foreground">Gross commission ({formatBps(deal.commission.rate_bps)})</dt>
          <dd className="tabular text-right font-medium">{formatMoney(gross)}</dd>
          {deal.commission.splits.map((s) => (
            <div key={s.party} className="contents">
              <dt className="text-muted-foreground">{splitLabel(s, deal)}</dt>
              <dd className="tabular text-right">{formatMoney(Math.round((s.amount_cents / Math.max(1, deal.commission.total_cents)) * gross))}</dd>
            </div>
          ))}
        </dl>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending || !finalCents}>
            {m.isPending ? <Loader2Icon className="animate-spin" /> : <CheckCircle2Icon />} Confirm closing
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DealCard({ deal }: { deal: Deal }) {
  const update = useDealUpdate();
  const milestone = useMutation({
    mutationFn: ({ key, status }: { key: MilestoneKey; status: MilestoneStatus }) => api.deals.setMilestone(deal.id, key, status),
    onSuccess: (d, v) => {
      update(d);
      toast.success(`${MILESTONE_LABEL[v.key]} ${v.status === "DONE" ? "completed" : v.status === "WAIVED" ? "waived" : "reopened"}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const closed = deal.status === "CLOSED" || deal.status === "CANCELED";
  const signed = deal.documents.filter((d) => d.signed).length;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-col gap-4 border-b md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
            {deal.listing.cover_url ? <Image src={deal.listing.cover_url} alt="" fill sizes="96px" className="object-cover" /> : null}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl">{deal.listing.title}</h2>
              <StatusBadge map={DEAL_STATUS} value={deal.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              Buyer {deal.buyer.name} · opened {formatDate(deal.created_at)}
              {deal.closed_at ? ` · closed ${formatDate(deal.closed_at)}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Contract price</p>
            <p className="tabular font-serif text-2xl">{formatMoney(deal.price_cents)}</p>
          </div>
          {deal.status === "CLEAR_TO_CLOSE" ? <CloseDealDialog deal={deal} /> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-8 pt-6">
        <MilestoneStepper
          milestones={deal.milestones}
          renderAction={
            closed
              ? undefined
              : (m) => (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" aria-label={`Update ${MILESTONE_LABEL[m.key]}`} disabled={milestone.isPending}>
                        <MoreHorizontalIcon /> Update
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center">
                      {m.status !== "DONE" ? <DropdownMenuItem onSelect={() => milestone.mutate({ key: m.key, status: "DONE" })}>Mark done</DropdownMenuItem> : null}
                      {m.status !== "WAIVED" && m.key !== "CLOSING" ? <DropdownMenuItem onSelect={() => milestone.mutate({ key: m.key, status: "WAIVED" })}>Waive</DropdownMenuItem> : null}
                      {m.status !== "PENDING" ? <DropdownMenuItem onSelect={() => milestone.mutate({ key: m.key, status: "PENDING" })}>Reopen</DropdownMenuItem> : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
          }
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="space-y-3 rounded-xl border p-4">
            <h3 className="font-sans text-sm font-medium">Earnest money</h3>
            <p className="tabular font-serif text-2xl">{formatMoney(deal.earnest_money.amount_cents)}</p>
            <StatusBadge map={EARNEST_STATUS} value={deal.earnest_money.status} />
          </section>
          <section className="space-y-3 rounded-xl border p-4">
            <div className="flex items-baseline justify-between">
              <h3 className="font-sans text-sm font-medium">Commission</h3>
              <span className="text-xs text-muted-foreground">{formatBps(deal.commission.rate_bps)} of price</span>
            </div>
            <p className="tabular font-serif text-2xl">{formatMoney(deal.commission.total_cents)}</p>
            <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              {deal.commission.splits.map((s, i) => (
                <span key={s.party} style={{ width: `${(s.amount_cents / Math.max(1, deal.commission.total_cents)) * 100}%` }} className={i === 0 ? "bg-gold" : i === 1 ? "bg-chart-2" : "bg-chart-3"} />
              ))}
            </div>
            <ul className="space-y-1 text-sm">
              {deal.commission.splits.map((s) => (
                <li key={s.party} className="flex justify-between">
                  <span className="text-muted-foreground">{splitLabel(s, deal)}</span>
                  <span className="tabular">{formatMoney(s.amount_cents)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="space-y-3 rounded-xl border p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-sans text-sm font-medium">
                Documents <span className="font-normal text-muted-foreground">· {signed}/{deal.documents.length} signed</span>
              </h3>
              {!closed ? <AddDocumentDialog deal={deal} /> : null}
            </div>
            <ul className="space-y-2">
              {deal.documents.map((d) => (
                <li key={d.id} className="flex items-center gap-2 text-sm">
                  {d.signed ? <FileCheck2Icon className="size-4 text-success" aria-label="Signed" /> : <FileIcon className="size-4 text-muted-foreground" aria-label="Awaiting signature" />}
                  <span className="min-w-0 flex-1 truncate">{d.name}</span>
                  <span className="text-xs text-muted-foreground">{d.signed ? formatDate(d.signed_at, "MMM d") : "Pending"}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </CardContent>
    </Card>
  );
}

export function DealsBoard() {
  const q = useQuery({ queryKey: qk.agentDeals, queryFn: () => api.agent.deals() });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const deals = q.data?.data ?? [];
  const open = deals.filter((d) => !["CLOSED", "CANCELED"].includes(d.status));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Transactions" title="Deals" description="Accepted offers move into escrow. Track milestones, documents and commission through to closing." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="In escrow" value={open.length} icon={FileSignatureIcon} />
        <StatCard label="Volume under contract" value={formatPriceShort(open.reduce((s, d) => s + d.price_cents, 0))} />
        <StatCard label="Pending commission" value={formatPriceShort(open.reduce((s, d) => s + d.commission.total_cents, 0))} />
      </div>
      {q.isPending ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : deals.length === 0 ? (
        <EmptyState icon={FileSignatureIcon} title="No deals yet" description="When you accept an offer, the transaction opens here." />
      ) : (
        <div className="space-y-6">
          {deals.map((d) => (
            <DealCard key={d.id} deal={d} />
          ))}
        </div>
      )}
    </div>
  );
}

function splitLabel(s: CommissionSplit, deal: Deal): string {
  if (s.party === "AGENT") return `Agent · ${deal.agent.name}`;
  return s.party === "BROKERAGE" ? "Brokerage" : "Referral";
}

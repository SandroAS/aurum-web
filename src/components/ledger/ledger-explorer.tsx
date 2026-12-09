"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ScaleIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/browser";
import type { LedgerAccount, LedgerAccountKind } from "@/lib/api/types";
import { formatDateTime, formatMoney } from "@/lib/format";
import { LEDGER_KIND_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const KIND_ORDER: LedgerAccountKind[] = ["CASH", "ESCROW", "COMMISSION_RECEIVABLE", "RENT_RECEIVABLE", "AGENT_PAYABLE", "OWNER_PAYABLE", "BROKERAGE_REVENUE", "PM_FEE_REVENUE"];
/** Debit-normal accounts (assets) vs credit-normal (liabilities, revenue) — drives sign display. */
const DEBIT_NORMAL = new Set<LedgerAccountKind>(["CASH", "ESCROW", "COMMISSION_RECEIVABLE", "RENT_RECEIVABLE"]);

function AccountButton({ a, selected, onSelect }: { a: LedgerAccount; selected: boolean; onSelect: () => void }) {
  const normal = DEBIT_NORMAL.has(a.kind) ? a.balance_cents : -a.balance_cents;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:border-gold/60 focus-visible:outline-2 focus-visible:outline-ring",
        selected ? "border-gold bg-gold-soft/40" : "bg-card",
      )}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{a.name}</span>
        <span className="block text-[0.7rem] uppercase tracking-wider text-muted-foreground">{a.owner_type.toLowerCase()}</span>
      </span>
      <span className="tabular text-sm font-medium">{formatMoney(normal)}</span>
    </button>
  );
}

export function LedgerExplorer({ eyebrow = "Double-entry" }: { eyebrow?: string }) {
  const accounts = useQuery({ queryKey: qk.ledgerAccounts, queryFn: () => api.ledger.accounts() });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const list = useMemo(() => accounts.data?.data ?? [], [accounts.data]);
  const selected = list.find((a) => a.id === selectedId) ?? list[0];

  const groups = useMemo(
    () =>
      KIND_ORDER.map((kind) => ({ kind, accounts: list.filter((a) => a.kind === kind) })).filter((g) => g.accounts.length),
    [list],
  );

  const entries = useInfiniteQuery({
    queryKey: qk.ledgerEntries(selected?.id ?? "none"),
    queryFn: ({ pageParam }) => api.ledger.entries(selected!.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: !!selected,
  });
  const rows = entries.data?.pages.flatMap((p) => p.data) ?? [];
  const debits = rows.filter((r) => r.direction === "DEBIT").reduce((s, r) => s + r.amount_cents, 0);
  const credits = rows.filter((r) => r.direction === "CREDIT").reduce((s, r) => s + r.amount_cents, 0);

  return (
    <div data-testid="ledger-explorer">
      <PageHeader eyebrow={eyebrow} title="Ledger" description="Accounts and postings from the double-entry ledger. Commission, rent and escrow movements are recorded as balanced transactions." />
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-gold/40 bg-gold-soft/30 p-4 text-sm">
        <ScaleIcon className="mt-0.5 size-4 shrink-0 text-gold-strong" aria-hidden />
        <p>
          <span className="font-medium">Every transaction balances to zero.</span>{" "}
          <span className="text-muted-foreground">Each posting is written with its counter-entries in the same database transaction, so Σ debits = Σ credits for every transaction id. Balances are derived, never edited.</span>
        </p>
      </div>
      {accounts.error ? <ErrorState error={accounts.error} onRetry={() => accounts.refetch()} /> : null}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-5">
          {accounts.isLoading ? (
            Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-14 w-full" />)
          ) : list.length === 0 ? (
            <EmptyState icon={ScaleIcon} title="No ledger accounts" />
          ) : (
            groups.map((g) => (
              <div key={g.kind}>
                <p className="mb-2 text-[0.65rem] font-medium uppercase tracking-[0.22em] text-muted-foreground">{LEDGER_KIND_LABEL[g.kind]}</p>
                <div className="space-y-1.5">
                  {g.accounts.map((a) => (
                    <AccountButton key={a.id} a={a} selected={a.id === selected?.id} onSelect={() => setSelectedId(a.id)} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="border-b">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <CardTitle>{selected ? `${LEDGER_KIND_LABEL[selected.kind]} · ${selected.name}` : "Entries"}</CardTitle>
                <CardDescription>{selected ? <code className="font-mono text-[0.7rem]">{selected.id}</code> : "Select an account"}</CardDescription>
              </div>
              {selected ? (
                <div className="flex gap-6 text-right text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Debits (loaded)</p>
                    <p className="tabular font-medium">{formatMoney(debits)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Credits (loaded)</p>
                    <p className="tabular font-medium">{formatMoney(credits)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Balance</p>
                    <p className="tabular font-serif text-xl">{formatMoney(DEBIT_NORMAL.has(selected.kind) ? selected.balance_cents : -selected.balance_cents)}</p>
                  </div>
                </div>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {entries.isLoading ? (
              <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
            ) : entries.error ? (
              <div className="p-5"><ErrorState error={entries.error} onRetry={() => entries.refetch()} /></div>
            ) : rows.length === 0 ? (
              <EmptyState icon={ScaleIcon} title="No postings yet" description="Entries will appear when money moves through this account." className="m-5" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Memo</TableHead>
                    <TableHead>Transaction</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="tabular text-muted-foreground">{formatDateTime(e.created_at)}</TableCell>
                      <TableCell className="max-w-[22rem] truncate whitespace-normal">{e.memo}</TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.7rem]" title={e.transaction_id}>{e.transaction_id.slice(-10)}</code>
                      </TableCell>
                      <TableCell className="tabular text-right">{e.direction === "DEBIT" ? formatMoney(e.amount_cents) : ""}</TableCell>
                      <TableCell className="tabular text-right">{e.direction === "CREDIT" ? formatMoney(e.amount_cents) : ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {entries.hasNextPage ? (
              <div className="border-t p-4 text-center">
                <Button variant="outline" size="sm" onClick={() => entries.fetchNextPage()} disabled={entries.isFetchingNextPage}>
                  {entries.isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              </div>
            ) : rows.length ? (
              <p className="border-t p-3 text-center text-xs text-muted-foreground">
                <Badge variant="outline">{rows.length}</Badge> entries · end of ledger
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

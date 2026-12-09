"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BarChart3Icon, ExternalLinkIcon, EyeIcon, HeartIcon, HomeIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, SearchIcon, CalendarClockIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { ListingStatus } from "@/lib/api/types";
import { formatMoney, formatRelative } from "@/lib/format";
import { LISTING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { LISTING_TRANSITIONS, TRANSITION_VERB } from "./listing-status";

const TABS: (ListingStatus | "ALL")[] = ["ALL", "ACTIVE", "COMING_SOON", "UNDER_CONTRACT", "DRAFT", "SOLD", "OFF_MARKET"];

export function ListingsTable() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<ListingStatus | "ALL">("ALL");
  const [q, setQ] = useState("");
  const query = useQuery({ queryKey: qk.agentListings(), queryFn: () => api.agent.listings() });
  const all = useMemo(() => query.data?.data ?? [], [query.data]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: all.length };
    for (const l of all) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [all]);
  const rows = all.filter(
    (l) => (tab === "ALL" || l.status === tab) && (!q || `${l.title} ${l.address.neighborhood} ${l.address.city}`.toLowerCase().includes(q.toLowerCase())),
  );

  const status = useMutation({
    mutationFn: ({ id, to }: { id: string; to: ListingStatus }) => api.agent.setListingStatus(id, to),
    onSuccess: (l) => {
      toast.success(`${l.title} is now ${LISTING_STATUS[l.status].label.toLowerCase()}`);
      void qc.invalidateQueries({ queryKey: ["agent", "listings"] });
      void qc.invalidateQueries({ queryKey: qk.agentDashboard });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="My listings"
        description="Every property you represent — from private drafts to recorded sales."
        actions={
          <Button asChild>
            <Link href="/agent/listings/new">
              <PlusIcon /> New listing
            </Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 overflow-x-auto px-1">
          <Tabs value={tab} onValueChange={(v) => setTab(v as ListingStatus | "ALL")}>
            <TabsList>
              {TABS.map((t) => (
                <TabsTrigger key={t} value={t}>
                  {t === "ALL" ? "All" : LISTING_STATUS[t].label}
                  <span className="tabular text-xs text-muted-foreground">{counts[t] ?? 0}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <div className="relative w-full lg:w-72">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or neighborhood" className="pl-9" aria-label="Search listings" />
        </div>
      </div>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <Card className="space-y-3 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </Card>
      ) : rows.length === 0 ? (
        <EmptyState icon={HomeIcon} title="No listings here" description="Try another status or create a new listing." action={<Button asChild><Link href="/agent/listings/new">New listing</Link></Button>} />
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Property</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">DOM</TableHead>
                <TableHead>Engagement</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <Link href={`/agent/listings/${l.id}`} className="flex items-center gap-3">
                      <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                        {l.media[0] ? <Image src={l.media[0].url} alt="" fill sizes="64px" className="object-cover" /> : null}
                      </div>
                      <div className="min-w-0">
                        <p className="max-w-[260px] truncate font-medium hover:underline">{l.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {l.address.neighborhood} · {l.kind === "LEASE" ? "Lease" : "Sale"}
                          {l.visibility === "PRIVATE_EXCLUSIVE" ? " · Private" : ""}
                        </p>
                      </div>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge map={LISTING_STATUS} value={l.status} />
                  </TableCell>
                  <TableCell className="tabular text-right">
                    {formatMoney(l.status === "SOLD" ? l.sold_price_cents : l.price_cents)}
                    {l.kind === "LEASE" ? <span className="text-xs text-muted-foreground">/mo</span> : null}
                  </TableCell>
                  <TableCell className="tabular text-right">{l.days_on_market}</TableCell>
                  <TableCell>
                    <div className="tabular flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1" title="Views">
                        <EyeIcon className="size-3.5" /> {l.stats?.views.toLocaleString() ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Saves">
                        <HeartIcon className="size-3.5" /> {l.stats?.saves ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Showings">
                        <CalendarClockIcon className="size-3.5" /> {l.stats?.showings ?? 0}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatRelative(l.updated_at)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${l.title}`}>
                          <MoreHorizontalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/agent/listings/${l.id}`}>
                            <PencilIcon /> Edit listing
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/agent/listings/${l.id}?tab=insights`}>
                            <BarChart3Icon /> Insights
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/listings/${l.slug}`} target="_blank">
                            <ExternalLinkIcon /> View public page
                          </Link>
                        </DropdownMenuItem>
                        {LISTING_TRANSITIONS[l.status].length ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel>Change status</DropdownMenuLabel>
                            {LISTING_TRANSITIONS[l.status].map((to) => (
                              <DropdownMenuItem key={to} onSelect={() => status.mutate({ id: l.id, to })}>
                                {TRANSITION_VERB[to]}
                              </DropdownMenuItem>
                            ))}
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

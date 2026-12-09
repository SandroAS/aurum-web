"use client";

import Image from "next/image";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckIcon, FileSignatureIcon, Loader2Icon, LockKeyholeIcon, XIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { UserAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { PrivateAccessRequest, PrivateAccessStatus } from "@/lib/api/types";
import { formatRelative } from "@/lib/format";
import { qk } from "@/lib/query-keys";

const STATUS_TONE: Record<PrivateAccessStatus, "gold" | "success" | "destructive"> = { PENDING: "gold", APPROVED: "success", DENIED: "destructive" };

function Row({ r }: { r: PrivateAccessRequest }) {
  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: (d: "approve" | "deny") => (d === "approve" ? api.agent.approveAccess(r.id) : api.agent.denyAccess(r.id)),
    onSuccess: async (_x, d) => {
      toast.success(d === "approve" ? `Access granted to ${r.client?.name}` : "Request denied");
      await qc.invalidateQueries({ queryKey: qk.privateAccess });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <li>
      <Card className="flex flex-col gap-4 p-4 md:flex-row md:items-center">
        <div className="relative h-20 w-full shrink-0 overflow-hidden rounded-lg bg-muted md:w-32">
          {r.listing?.cover_url ? <Image src={r.listing.cover_url} alt="" fill sizes="128px" className="object-cover" /> : null}
          <Badge variant="glass" className="absolute left-2 top-2">
            <LockKeyholeIcon /> Private
          </Badge>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <UserAvatar name={r.client?.name ?? "Client"} src={r.client?.avatar_url} className="size-7" />
            <p className="font-medium">{r.client?.name}</p>
            <span className="text-xs text-muted-foreground">→ {r.listing?.title}</span>
          </div>
          {r.message ? <p className="text-sm italic text-muted-foreground">“{r.message}”</p> : null}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge variant={STATUS_TONE[r.status]}>{r.status.toLowerCase()}</Badge>
            <Badge variant={r.nda_signed ? "success" : "outline"}>
              <FileSignatureIcon /> {r.nda_signed ? "NDA signed" : "NDA pending"}
            </Badge>
            {r.created_at ? <span className="text-xs text-muted-foreground">{formatRelative(r.created_at)}</span> : null}
          </div>
        </div>
        {r.status === "PENDING" ? (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => decide.mutate("deny")} disabled={decide.isPending}>
              <XIcon /> Deny
            </Button>
            {r.nda_signed ? (
              <Button onClick={() => decide.mutate("approve")} disabled={decide.isPending}>
                {decide.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Approve
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="rounded-md focus-visible:outline-2 focus-visible:outline-ring">
                    <Button disabled aria-disabled>
                      <CheckIcon /> Approve
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>The client must sign the NDA before you can approve.</TooltipContent>
              </Tooltip>
            )}
          </div>
        ) : null}
      </Card>
    </li>
  );
}

export function AccessQueue() {
  const q = useQuery({ queryKey: qk.privateAccess, queryFn: () => api.agent.privateAccess() });
  const [tab, setTab] = useState<PrivateAccessStatus | "ALL">("PENDING");
  const all = q.data?.data ?? [];
  const rows = all.filter((r) => tab === "ALL" || r.status === tab);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Off-market"
        title="Private access"
        description="Clients request access to your private exclusives. Once they sign the NDA, approve to reveal price, address and the full gallery."
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as PrivateAccessStatus | "ALL")}>
        <TabsList>
          {(["PENDING", "APPROVED", "DENIED", "ALL"] as const).map((t) => (
            <TabsTrigger key={t} value={t}>
              {t === "ALL" ? "All" : t[0] + t.slice(1).toLowerCase()}
              <span className="tabular text-xs text-muted-foreground">{t === "ALL" ? all.length : all.filter((r) => r.status === t).length}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {q.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={LockKeyholeIcon} title="No requests" description="Access requests for your private exclusives will appear here." />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <Row key={r.id} r={r} />
          ))}
        </ul>
      )}
    </div>
  );
}

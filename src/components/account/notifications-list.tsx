"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon, CheckCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Notification } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { INBOX_KEY } from "./keys";
import { cn } from "@/lib/utils";
import { ListSkeleton } from "./bits";

type Page = { data: Notification[]; next_cursor: string | null };

export function NotificationsList() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: INBOX_KEY, queryFn: () => api.me.notifications() });
  const read = useMutation({
    mutationFn: (ids: string[] | "all") => api.me.markRead(ids),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: INBOX_KEY });
      const prev = qc.getQueryData<Page>(INBOX_KEY);
      const now = new Date().toISOString();
      qc.setQueryData<Page>(INBOX_KEY, (old) =>
        old ? { ...old, data: old.data.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, read_at: n.read_at ?? now } : n)) } : old,
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(INBOX_KEY, ctx?.prev);
      toast.error(errorMessage(e));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
  const items = q.data?.data ?? [];
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        actions={
          unread ? (
            <Button variant="outline" onClick={() => read.mutate("all")}>
              <CheckCheckIcon /> Mark all read
            </Button>
          ) : null
        }
      />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isPending ? <ListSkeleton rows={4} /> : null}
      {q.data && items.length === 0 ? <EmptyState icon={BellIcon} title="Nothing here yet" description="Offer updates, showing confirmations and new matches will appear here." /> : null}
      {items.length ? (
        <Card className="divide-y overflow-hidden p-0">
          {items.map((n) => (
            <div key={n.id} className={cn("flex gap-4 p-5 transition-colors", !n.read_at && "bg-gold-soft/30")}>
              <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", n.read_at ? "bg-border" : "bg-gold")} aria-label={n.read_at ? "Read" : "Unread"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{n.title}</p>
                  <time className="text-xs text-muted-foreground" dateTime={n.created_at} title={formatDateTime(n.created_at)}>
                    {formatRelative(n.created_at)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
                <div className="mt-2 flex gap-3 text-xs">
                  {n.link ? (
                    <Link href={n.link} onClick={() => !n.read_at && read.mutate([n.id])} className="font-medium underline-offset-4 hover:underline">
                      Open
                    </Link>
                  ) : null}
                  {!n.read_at ? (
                    <button className="text-muted-foreground underline-offset-4 hover:underline" onClick={() => read.mutate([n.id])}>
                      Mark as read
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api/browser";
import { formatRelative } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export function NotificationBell() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: qk.notifications, queryFn: () => api.me.notifications(), refetchInterval: 60_000 });
  const items = data?.data ?? [];
  const unread = items.filter((n) => !n.read_at).length;
  const markAll = useMutation({
    mutationFn: () => api.me.markRead("all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="relative rounded-full" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
          <BellIcon />
          {unread ? <span className="absolute right-1 top-1 size-2 rounded-full bg-gold ring-2 ring-background" /> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-serif text-lg">Notifications</p>
          {unread ? (
            <button className="text-xs text-muted-foreground underline-offset-4 hover:underline" onClick={() => markAll.mutate()}>
              Mark all read
            </button>
          ) : null}
        </div>
        <ul className="max-h-96 divide-y overflow-y-auto">
          {items.length === 0 ? <li className="px-4 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</li> : null}
          {items.slice(0, 8).map((n) => (
            <li key={n.id}>
              <Link href={n.link ?? "#"} className={cn("block px-4 py-3 transition-colors hover:bg-accent", !n.read_at && "bg-gold-soft/40")}>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                <p className="mt-1 text-[0.7rem] text-muted-foreground">{formatRelative(n.created_at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

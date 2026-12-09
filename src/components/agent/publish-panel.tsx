"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlusIcon, ExternalLinkIcon, Loader2Icon, LockIcon } from "lucide-react";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Listing, ListingStatus } from "@/lib/api/types";
import { formatDateTime, formatTime } from "@/lib/format";
import { LISTING_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { LISTING_TRANSITIONS, TRANSITION_VERB } from "./listing-status";

export function PublishPanel({ listing }: { listing: Listing }) {
  const qc = useQueryClient();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const refresh = () =>
    Promise.all([qc.invalidateQueries({ queryKey: qk.listing(listing.id) }), qc.invalidateQueries({ queryKey: ["agent", "listings"] })]);

  const status = useMutation({
    mutationFn: (to: ListingStatus) => api.agent.setListingStatus(listing.id, to),
    onSuccess: async (l) => {
      toast.success(`Listing is now ${LISTING_STATUS[l.status].label.toLowerCase()}`);
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const openHouse = useMutation({
    mutationFn: () => api.agent.addOpenHouse(listing.id, { starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), private: isPrivate }),
    onSuccess: async () => {
      toast.success("Open house scheduled");
      setStart("");
      setEnd("");
      setIsPrivate(false);
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const transitions = LISTING_TRANSITIONS[listing.status];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
          <CardDescription>Listings move through a controlled lifecycle. Publishing requires at least one photo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Current</span>
            <StatusBadge map={LISTING_STATUS} value={listing.status} />
            {listing.visibility === "PRIVATE_EXCLUSIVE" ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <LockIcon className="size-3" /> Private exclusive
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {transitions.length === 0 ? <p className="text-sm text-muted-foreground">This listing is closed — no further transitions.</p> : null}
            {transitions.map((to) => (
              <Button key={to} variant={to === "ACTIVE" ? "gold" : "outline"} disabled={status.isPending} onClick={() => status.mutate(to)}>
                {status.isPending && status.variables === to ? <Loader2Icon className="animate-spin" /> : null}
                {TRANSITION_VERB[to]}
              </Button>
            ))}
          </div>
          <Button asChild variant="link" className="px-0">
            <Link href={`/listings/${listing.slug}`} target="_blank">
              Preview public page <ExternalLinkIcon />
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Open houses</CardTitle>
          <CardDescription>Public events appear on the listing page; private previews are invitation-only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ul className="space-y-2">
            {listing.open_houses.length === 0 ? <li className="text-sm text-muted-foreground">No open houses scheduled.</li> : null}
            {listing.open_houses.map((o) => (
              <li key={o.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                <span>
                  {formatDateTime(o.starts_at)} – {formatTime(o.ends_at)}
                </span>
                <span className="text-xs text-muted-foreground">{o.private ? "Private preview" : "Public"}</span>
              </li>
            ))}
          </ul>
          <form
            className="space-y-3 rounded-lg border bg-muted/30 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!start || !end || end <= start) {
                toast.error("End time must be after the start");
                return;
              }
              openHouse.mutate();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="oh-start">Starts</Label>
                <Input id="oh-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="oh-end">Ends</Label>
                <Input id="oh-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="oh-private" className="flex items-center gap-2 font-normal">
                <Switch id="oh-private" checked={isPrivate} onCheckedChange={setIsPrivate} /> Private preview
              </Label>
              <Button type="submit" size="sm" disabled={openHouse.isPending}>
                {openHouse.isPending ? <Loader2Icon className="animate-spin" /> : <CalendarPlusIcon />} Schedule
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

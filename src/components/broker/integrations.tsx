"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CodeIcon, KeyRoundIcon, Loader2Icon, PlusIcon, RotateCwIcon, ShieldCheckIcon, TimerResetIcon, InboxIcon, WebhookIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import { WEBHOOK_EVENTS, type Paginated, type WebhookDelivery, type WebhookDeliveryStatus } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { DELIVERY_STATUS } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

const TABS: { value: "ALL" | WebhookDeliveryStatus; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "SUCCEEDED", label: "Delivered" },
  { value: "FAILED", label: "Retrying" },
  { value: "PENDING", label: "Pending" },
  { value: "DEAD", label: "Dead-lettered" },
];

function AddEndpointDialog() {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("https://");
  const [events, setEvents] = useState<string[]>(["listing.published", "listing.updated"]);
  const [touched, setTouched] = useState(false);
  const qc = useQueryClient();
  const urlError = !/^https:\/\/[^\s/$.?#].[^\s]*$/.test(url) ? "Endpoint URL must be a valid https:// URL" : null;
  const eventsError = events.length === 0 ? "Select at least one event" : null;
  const m = useMutation({
    mutationFn: () => api.integrations.createEndpoint({ url, events }),
    onSuccess: (ep) => {
      toast.success("Endpoint added", { description: `Signing secret ${ep.secret} — copy it now, it is shown only once.` });
      setOpen(false);
      setUrl("https://");
      setTouched(false);
      void qc.invalidateQueries({ queryKey: qk.webhookEndpoints });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> Add endpoint
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add webhook endpoint</DialogTitle>
          <DialogDescription>Aurum will POST signed JSON events to this URL.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!urlError && !eventsError) m.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="wh-url">Endpoint URL</Label>
            <Input id="wh-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={touched && !!urlError} placeholder="https://example.com/webhooks/aurum" />
            {touched && urlError ? <p className="text-xs text-destructive">{urlError}</p> : null}
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Events</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {WEBHOOK_EVENTS.map((ev) => (
                <Label key={ev} htmlFor={`ev-${ev}`} className="flex items-center gap-2.5 rounded-md border p-2.5 font-mono text-xs font-normal">
                  <Checkbox id={`ev-${ev}`} checked={events.includes(ev)} onCheckedChange={(v) => setEvents(v ? [...events, ev] : events.filter((x) => x !== ev))} />
                  {ev}
                </Label>
              ))}
            </div>
            {touched && eventsError ? <p className="text-xs text-destructive">{eventsError}</p> : null}
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={m.isPending}>
              {m.isPending ? <Loader2Icon className="animate-spin" /> : null} Add endpoint
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Integrations() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("ALL");
  const [inspect, setInspect] = useState<WebhookDelivery | null>(null);
  const status = tab === "ALL" ? undefined : tab;
  const endpoints = useQuery({ queryKey: qk.webhookEndpoints, queryFn: () => api.integrations.endpoints() });
  const deliveries = useQuery({
    queryKey: qk.webhookDeliveries(status),
    queryFn: () => api.integrations.deliveries(status),
    // Poll while anything is in flight so retries visibly settle.
    refetchInterval: (q) => ((q.state.data as Paginated<WebhookDelivery> | undefined)?.data.some((d) => d.status === "PENDING") ? 1500 : false),
  });
  const retry = useMutation({
    mutationFn: (id: string) => api.integrations.retryDelivery(id),
    onMutate: async (id) => {
      const key = qk.webhookDeliveries(status);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Paginated<WebhookDelivery>>(key);
      qc.setQueryData<Paginated<WebhookDelivery>>(key, (old) => old && { ...old, data: old.data.map((d) => (d.id === id ? { ...d, status: "PENDING" } : d)) });
      return { prev, key };
    },
    onError: (e, _id, ctx) => {
      if (ctx) qc.setQueryData(ctx.key, ctx.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: () => toast.success("Delivery re-queued"),
    onSettled: () => qc.invalidateQueries({ queryKey: ["integrations", "deliveries"] }),
  });
  const all = deliveries.data?.data ?? [];

  return (
    <div data-testid="integrations-page">
      <PageHeader eyebrow="Developers" title="Integrations" description="Outbound webhooks to partner CRMs, media sites and syndication feeds — signed, retried and dead-lettered." actions={<AddEndpointDialog />} />

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { icon: ShieldCheckIcon, title: "HMAC-signed", body: "Every request carries X-Aurum-Signature: an HMAC-SHA256 of the timestamp and raw body with the endpoint secret. Verify it and reject stale timestamps." },
          { icon: TimerResetIcon, title: "Exponential backoff", body: "Non-2xx responses or timeouts are retried with exponential backoff (10s → 20s → 40s → …, capped at 1h), up to 5 attempts by default." },
          { icon: InboxIcon, title: "Dead-letter queue", body: "After the final attempt a delivery moves to the DLQ. Fix the receiver, then retry here — events are idempotent by id." },
        ].map((c) => (
          <Card key={c.title} className="p-5">
            <c.icon className="size-5 text-gold-strong" aria-hidden />
            <p className="mt-3 font-serif text-lg">{c.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{c.body}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Endpoints</CardTitle>
          <CardDescription>Receivers subscribed to brokerage events.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {endpoints.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : endpoints.error ? (
            <ErrorState error={endpoints.error} onRetry={() => endpoints.refetch()} />
          ) : (endpoints.data?.data ?? []).length === 0 ? (
            <EmptyState icon={WebhookIcon} title="No endpoints" description="Add an endpoint to start receiving events." />
          ) : (
            endpoints.data!.data.map((ep) => (
              <div key={ep.id} className="flex flex-col gap-3 rounded-lg border p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0 space-y-2">
                  <p className="flex items-center gap-2 truncate font-mono text-sm">
                    <span className={ep.active ? "size-2 rounded-full bg-success" : "size-2 rounded-full bg-muted-foreground"} aria-hidden />
                    {ep.url}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ep.events.map((e) => (
                      <span key={e} className="rounded-full border bg-muted/60 px-2 py-0.5 font-mono text-[0.7rem]">{e}</span>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><KeyRoundIcon className="size-3.5" /> <code className="font-mono">{ep.secret}</code></span>
                  <Badge variant={ep.active ? "success" : "outline"}>{ep.active ? "Active" : "Paused"}</Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card className="mt-6 overflow-hidden">
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <CardTitle>Deliveries</CardTitle>
            <CardDescription>Latest attempts across all endpoints.</CardDescription>
          </div>
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList className="flex-wrap">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="p-0">
          {deliveries.isLoading ? (
            <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : deliveries.error ? (
            <div className="p-5"><ErrorState error={deliveries.error} onRetry={() => deliveries.refetch()} /></div>
          ) : all.length === 0 ? (
            <EmptyState icon={InboxIcon} title="Nothing here" description="No deliveries match this filter." className="m-5" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Attempts</TableHead>
                  <TableHead>Response</TableHead>
                  <TableHead>Next attempt</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {all.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="max-w-[15rem]">
                      <p className="font-mono text-xs">{d.event_type}</p>
                      <p className="truncate text-xs text-muted-foreground" title={d.endpoint_url}>{d.endpoint_url?.replace("https://", "")}</p>
                    </TableCell>
                    <TableCell><StatusBadge map={DELIVERY_STATUS} value={d.status} /></TableCell>
                    <TableCell className="tabular text-right">{d.attempts}</TableCell>
                    <TableCell className="max-w-[13rem]">
                      {d.last_status_code ? <code className={d.last_status_code < 300 ? "font-mono text-xs text-success" : "font-mono text-xs text-destructive"}>{d.last_status_code}</code> : <span className="text-xs text-muted-foreground">—</span>}
                      {d.last_error ? <p className="truncate text-xs text-muted-foreground" title={d.last_error}>{d.last_error}</p> : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{d.next_attempt_at ? formatRelative(d.next_attempt_at) : "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground" title={formatDateTime(d.created_at)}>{formatRelative(d.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setInspect(d)} aria-label={`View payload of ${d.event_type}`}>
                          <CodeIcon /> <span className="hidden 2xl:inline">Payload</span>
                        </Button>
                        {d.status === "FAILED" || d.status === "DEAD" ? (
                          <Button variant="outline" size="sm" onClick={() => retry.mutate(d.id)} disabled={retry.isPending && retry.variables === d.id}>
                            <RotateCwIcon className={retry.isPending && retry.variables === d.id ? "animate-spin" : undefined} /> Retry
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={!!inspect} onOpenChange={(o) => !o && setInspect(null)}>
        <SheetContent className="sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{inspect?.event_type}</SheetTitle>
            <SheetDescription>Delivery {inspect?.id.slice(-12)} · {inspect ? DELIVERY_STATUS[inspect.status].label : ""}</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-5 pb-6">
            <div>
              <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Headers</p>
              <pre className="overflow-x-auto rounded-lg bg-ink p-4 font-mono text-xs leading-relaxed text-ivory">{`POST ${inspect?.endpoint_url ?? ""}
Content-Type: application/json
X-Aurum-Event: ${inspect?.event_type ?? ""}
X-Aurum-Delivery: ${inspect?.id ?? ""}
X-Aurum-Signature: t=…,v1=hmac_sha256(secret, t + "." + body)`}</pre>
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Body</p>
              <pre className="max-h-[50vh] overflow-auto rounded-lg bg-ink p-4 font-mono text-xs leading-relaxed text-ivory">{JSON.stringify(inspect?.payload ?? {}, null, 2)}</pre>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

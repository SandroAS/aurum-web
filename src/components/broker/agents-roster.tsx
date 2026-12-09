"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2Icon, PencilIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { BrokerAgent, Paginated } from "@/lib/api/types";
import { formatBps, formatPriceShort } from "@/lib/format";
import { qk } from "@/lib/query-keys";

const inviteSchema = z.object({
  name: z.string().min(2, "Enter the agent's name"),
  email: z.string().email("Enter a valid email"),
  title: z.string().min(2, "Enter a title"),
  split: z.number({ invalid_type_error: "Enter a percentage" }).min(0, "0–100%").max(100, "0–100%"),
});
type InviteValues = z.infer<typeof inviteSchema>;

function InviteDialog() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const form = useForm<InviteValues>({ resolver: zodResolver(inviteSchema), defaultValues: { name: "", email: "", title: "Associate Agent", split: 60 } });
  const m = useMutation({
    mutationFn: (v: InviteValues) => api.broker.inviteAgent({ name: v.name, email: v.email, title: v.title, commission_split_bps: Math.round(v.split * 100) }),
    onSuccess: (a) => {
      toast.success(`Invitation sent to ${a.email}`);
      setOpen(false);
      form.reset();
      void qc.invalidateQueries({ queryKey: qk.brokerAgents });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon /> Invite agent
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite an agent</DialogTitle>
          <DialogDescription>They&apos;ll receive an email to set a password and join Aurum Estates.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4" noValidate>
          {(
            [
              ["name", "Full name", "text"],
              ["email", "Email", "email"],
              ["title", "Title", "text"],
            ] as const
          ).map(([k, label, type]) => (
            <div key={k} className="space-y-2">
              <Label htmlFor={`inv-${k}`}>{label}</Label>
              <Input id={`inv-${k}`} type={type} aria-invalid={!!e[k]} {...form.register(k)} />
              {e[k] ? <p className="text-xs text-destructive">{e[k]?.message}</p> : null}
            </div>
          ))}
          <div className="space-y-2">
            <Label htmlFor="inv-split">Agent commission split (%)</Label>
            <Input id="inv-split" type="number" min={0} max={100} aria-invalid={!!e.split} {...form.register("split", { valueAsNumber: true })} />
            <p className="text-xs text-muted-foreground">Share of GCI paid to the agent; the brokerage keeps the remainder.</p>
            {e.split ? <p className="text-xs text-destructive">{e.split.message}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={m.isPending}>
              {m.isPending ? <Loader2Icon className="animate-spin" /> : null} Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SplitDialog({ agent }: { agent: BrokerAgent }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(agent.commission_split_bps / 100));
  const qc = useQueryClient();
  const num = Number(value);
  const invalid = value === "" || Number.isNaN(num) || num < 0 || num > 100;
  const m = useMutation({
    mutationFn: () => api.broker.updateAgent(agent.id, { commission_split_bps: Math.round(num * 100) }),
    onSuccess: () => {
      toast.success(`${agent.name}'s split updated to ${num}%`);
      setOpen(false);
      void qc.invalidateQueries({ queryKey: qk.brokerAgents });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setValue(String(agent.commission_split_bps / 100)); }}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Edit commission split for ${agent.name}`}>
          <PencilIcon />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Commission split</DialogTitle>
          <DialogDescription>{agent.name} — applies to deals closed from today.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!invalid) m.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="split-input">Agent share (%)</Label>
            <Input id="split-input" type="number" min={0} max={100} step={0.5} value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={invalid} />
            {invalid ? <p className="text-xs text-destructive">Split must be between 0% and 100%</p> : <p className="text-xs text-muted-foreground">Brokerage keeps {(100 - num).toFixed(1).replace(/\.0$/, "")}%.</p>}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={invalid || m.isPending}>
              {m.isPending ? <Loader2Icon className="animate-spin" /> : null} Save split
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AgentsRoster() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: qk.brokerAgents, queryFn: () => api.broker.agents() });
  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => api.broker.updateAgent(v.id, { active: v.active }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: qk.brokerAgents });
      const prev = qc.getQueryData<Paginated<BrokerAgent>>(qk.brokerAgents);
      qc.setQueryData<Paginated<BrokerAgent>>(qk.brokerAgents, (old) => old && { ...old, data: old.data.map((a) => (a.id === v.id ? { ...a, active: v.active } : a)) });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(qk.brokerAgents, ctx?.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: (a) => toast.success(`${a.name} ${a.active ? "reactivated" : "deactivated"}`),
  });
  const agents = data?.data ?? [];

  return (
    <div>
      <PageHeader eyebrow="Roster" title="Agents" description="Production, commission splits and access for every agent at the brokerage." actions={<InviteDialog />} />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : null}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-5">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : agents.length === 0 ? (
          <EmptyState icon={UsersIcon} title="No agents yet" description="Invite your first agent to start listing." className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent</TableHead>
                <TableHead className="text-right">Active listings</TableHead>
                <TableHead className="text-right">YTD volume</TableHead>
                <TableHead className="text-right">Deals</TableHead>
                <TableHead className="text-right">Split</TableHead>
                <TableHead>Active</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {agents.map((a) => (
                <TableRow key={a.id} className={a.active ? undefined : "opacity-60"}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar name={a.name} src={a.photo_url} className="size-9" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-medium">
                          {a.name}
                        </p>
                        <p className="max-w-[18rem] truncate text-xs text-muted-foreground">{a.title} · {a.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="tabular text-right">{a.active_listings}</TableCell>
                  <TableCell className="tabular text-right font-medium">{formatPriceShort(a.volume_ytd_cents)}</TableCell>
                  <TableCell className="tabular text-right">{a.deals_ytd}</TableCell>
                  <TableCell className="text-right">
                    <span className="tabular inline-flex items-center gap-1">
                      {formatBps(a.commission_split_bps)}
                      <SplitDialog agent={a} />
                    </span>
                  </TableCell>
                  <TableCell>
                    <Switch checked={a.active} onCheckedChange={(v) => toggle.mutate({ id: a.id, active: v })} aria-label={`${a.active ? "Deactivate" : "Activate"} ${a.name}`} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

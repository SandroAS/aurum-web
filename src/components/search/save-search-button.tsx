"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BellPlusIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { AlertFrequency, ListingQuery } from "@/lib/api/types";
import { PROPERTY_TYPE_PLURAL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";

function suggestName(q: ListingQuery) {
  const parts = [q.neighborhood ?? q.city ?? q.q ?? "All destinations"];
  if (q.property_type?.length === 1) parts.push(PROPERTY_TYPE_PLURAL[q.property_type[0]!]);
  if (q.min_beds) parts.push(`${q.min_beds}+ beds`);
  if (q.max_price) parts.push(`under $${Math.round(q.max_price / 100_000_000)}M`);
  return parts.join(" · ");
}

export function SaveSearchButton({ query, className }: { query: ListingQuery; className?: string }) {
  const { data: user } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [freq, setFreq] = useState<AlertFrequency>("INSTANT");

  const m = useMutation({
    mutationFn: () => {
      const { bbox: _bbox, ...filters } = query;
      return api.me.saveSearch({ name: name.trim() || suggestName(query), filters, alert_frequency: freq });
    },
    onSuccess: () => {
      toast.success("Search saved", { description: freq === "OFF" ? "Alerts are off." : `We'll alert you ${freq === "INSTANT" ? "as soon as" : "daily when"} new homes match.` });
      setOpen(false);
      void qc.invalidateQueries({ queryKey: qk.savedSearches });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label="Save search"
        className={className}
        onClick={() => {
          if (!user) {
            const qs = params.toString();
            router.push(`/login?next=${encodeURIComponent(pathname + (qs ? `?${qs}` : ""))}`);
            return;
          }
          if (user.role !== "CLIENT") {
            toast.info("Saved searches are available for client accounts");
            return;
          }
          setName(suggestName(query));
          setOpen(true);
        }}
      >
        <BellPlusIcon /> <span className="hidden sm:inline">Save search</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save this search</DialogTitle>
            <DialogDescription>Get alerted when new residences match these filters.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              m.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="ss-name">Name</Label>
              <Input id="ss-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ss-freq">Alerts</Label>
              <Select value={freq} onValueChange={(v) => setFreq(v as AlertFrequency)}>
                <SelectTrigger id="ss-freq">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INSTANT">Instantly</SelectItem>
                  <SelectItem value="DAILY">Daily digest</SelectItem>
                  <SelectItem value="OFF">No alerts</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={m.isPending}>
                {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
                Save search
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

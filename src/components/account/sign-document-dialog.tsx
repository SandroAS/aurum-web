"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileSignatureIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Deal, DealDocument } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { qk } from "@/lib/query-keys";

/** E-sign mock: preview → consent → typed legal name → POST /deals/{id}/documents/{docId}/sign. */
export function SignDocumentDialog({ deal, doc, defaultName }: { deal: Deal; doc: DealDocument; defaultName?: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [name, setName] = useState(defaultName ?? "");
  const valid = consent && name.trim().length >= 3;
  const m = useMutation({
    mutationFn: () => api.deals.signDocument(deal.id, doc.id, name.trim()),
    onSuccess: (d) => {
      qc.setQueryData(qk.deal(deal.id), d);
      qc.invalidateQueries({ queryKey: qk.myDeals });
      toast.success(`${doc.name} signed`);
      setOpen(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && !name && defaultName) setName(defaultName);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="gold">
          <FileSignatureIcon /> Review & sign
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{doc.name}</DialogTitle>
          <DialogDescription>{deal.listing.title} · please review before signing electronically.</DialogDescription>
        </DialogHeader>
        <div className="max-h-72 overflow-y-auto rounded-lg border bg-ivory p-6 text-ink shadow-inner dark:bg-card dark:text-foreground" aria-label="Document preview">
          <p className="text-center font-serif text-lg uppercase tracking-[0.2em]">{doc.name}</p>
          <p className="mt-1 text-center text-xs opacity-60">
            Property: {deal.listing.address.line1}, {deal.listing.address.city} · Prepared {formatDate(deal.created_at)}
          </p>
          <div className="mt-6 space-y-2" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <div key={i} className="h-2 rounded bg-current opacity-10" style={{ width: `${70 + ((i * 37) % 30)}%` }} />
            ))}
          </div>
          <div className="mt-8 flex items-end justify-between gap-6 border-t pt-4 text-xs">
            <div className="flex-1">
              <p className="h-8 font-serif text-2xl italic">{name}</p>
              <p className="border-t pt-1 opacity-60">Buyer signature</p>
            </div>
            <div>
              <p className="h-8">{name ? formatDate(new Date()) : ""}</p>
              <p className="border-t pt-1 opacity-60">Date</p>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <Checkbox id="esign-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
            <Label htmlFor="esign-consent" className="font-normal leading-snug">
              I agree to use electronic records and signatures, and I have reviewed this document.
            </Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="esign-name">Type your full legal name</Label>
            <Input id="esign-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} disabled={!valid || m.isPending}>
            {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
            Sign document
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

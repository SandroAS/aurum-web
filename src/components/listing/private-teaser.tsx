"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2Icon, ClockIcon, FileSignatureIcon, Loader2Icon, LockIcon, ShieldCheckIcon, XCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Listing, ListingPrivateAccess } from "@/lib/api/types";
import { baths, beds, formatSqft } from "@/lib/format";
import { PROPERTY_TYPE_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { useRequireClient } from "./use-require-client";

const NDA = [
  "1. Confidential Information. All information concerning the Property — including its address, price, photography, floor plans, ownership and terms of sale — is confidential and is disclosed solely to evaluate a potential purchase.",
  "2. Non-disclosure. Recipient shall not disclose, publish, photograph, or share Confidential Information with any third party other than Recipient's legal, financial and tax advisors bound by equivalent obligations.",
  "3. No Contact. Recipient shall not contact the owner, occupants, staff or neighbors of the Property except through Aurum Estates.",
  "4. No Circumvention. For 24 months, Recipient shall not acquire the Property other than through Aurum Estates.",
  "5. Term. These obligations survive for 24 months after signature or until the Property is publicly marketed, whichever is earlier.",
  "6. Electronic Signature. Typing your full legal name constitutes your electronic signature under the U.S. ESIGN Act.",
];

type Step = "message" | "nda" | "done";

export function PrivateTeaser({ listing }: { listing: Listing }) {
  const access = listing.private_access ?? null;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("message");
  const [message, setMessage] = useState("");
  const [request, setRequest] = useState<ListingPrivateAccess | null>(access);
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const { ensure, user } = useRequireClient();
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: qk.listing(listing.slug) });

  const requestAccess = useMutation({
    mutationFn: () => api.listings.requestPrivateAccess(listing.id, message.trim()),
    onSuccess: (r) => {
      setRequest(r);
      setStep(r.nda_signed ? "done" : "nda");
      void invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const sign = useMutation({
    mutationFn: () => api.listings.signNda(request!.id, signature.trim()),
    onSuccess: (r) => {
      setRequest(r);
      setStep("done");
      toast.success("NDA signed", { description: `${listing.agent.name} will review your request.` });
      void invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const current = request ?? access;
  const status: "none" | "needs_nda" | "pending" | "denied" = !current
    ? "none"
    : current.status === "DENIED"
      ? "denied"
      : !current.nda_signed
        ? "needs_nda"
        : "pending";

  const start = () => {
    if (!ensure("request private access")) return;
    setStep(status === "needs_nda" ? "nda" : status === "pending" ? "done" : "message");
    setMessage((m) => m || `I'm interested in ${listing.address.neighborhood} and would like to learn more about this residence.`);
    setSignature((s) => s || user?.name || "");
    setOpen(true);
  };

  const cover = listing.media[0]?.url;

  return (
    <div data-testid="private-teaser" className="relative isolate min-h-[100svh] overflow-hidden bg-ink text-ivory">
      {cover ? <Image src={cover} alt="" fill priority sizes="100vw" className="-z-10 scale-110 object-cover opacity-70 blur-2xl" /> : null}
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/60 via-black/50 to-ink" />
      <div className="container-page flex min-h-[100svh] flex-col justify-center pb-16 pt-32">
        <div className="mx-auto max-w-3xl text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-gold/60 text-gold">
            <LockIcon className="size-5" />
          </span>
          <p className="eyebrow mt-6 text-gold">Private exclusive · {listing.address.neighborhood}</p>
          <h1 className="mt-4 font-serif text-4xl leading-[1.05] sm:text-6xl">{listing.title.replace(/^Private Exclusive · /, "")}</h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-ivory/75">{listing.headline}</p>
          <dl className="mx-auto mt-10 grid max-w-2xl grid-cols-2 gap-px overflow-hidden rounded-xl border border-ivory/15 bg-ivory/10 text-left sm:grid-cols-4">
            {[
              ["Type", PROPERTY_TYPE_LABEL[listing.property_type]],
              ["Bedrooms", beds(listing.beds)],
              ["Bathrooms", baths(listing.baths, listing.half_baths)],
              ["Interior", formatSqft(listing.interior_sqft)],
            ].map(([k, v]) => (
              <div key={k} className="bg-ink/60 p-4 backdrop-blur">
                <dt className="text-[0.65rem] uppercase tracking-[0.22em] text-ivory/50">{k}</dt>
                <dd className="mt-1 text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ivory/50">Price, address and full portfolio available to verified buyers under NDA.</p>

          <div className="mt-10 flex flex-col items-center gap-3">
            {status === "pending" ? (
              <p className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-5 py-2.5 text-sm text-gold" role="status">
                <ClockIcon className="size-4" /> NDA signed — awaiting approval from {listing.agent.name}
              </p>
            ) : status === "denied" ? (
              <p className="inline-flex items-center gap-2 rounded-full border border-destructive/40 bg-destructive/10 px-5 py-2.5 text-sm" role="status">
                <XCircleIcon className="size-4" /> This request wasn&apos;t approved. Contact {listing.agent.name} for alternatives.
              </p>
            ) : (
              <Button data-testid="request-access" variant="gold" size="lg" onClick={start}>
                {status === "needs_nda" ? <FileSignatureIcon /> : <LockIcon />}
                {status === "needs_nda" ? "Sign NDA to continue" : "Request access"}
              </Button>
            )}
            <p className="flex items-center gap-2 text-xs text-ivory/55">
              <ShieldCheckIcon className="size-3.5" /> Presented by{" "}
              <Link href={`/agents/${listing.agent.slug}`} className="underline underline-offset-4 hover:text-ivory">
                {listing.agent.name}
              </Link>
              · Aurum Estates
            </p>
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <ol className="flex items-center gap-2 text-xs" aria-label="Access steps">
            {(["message", "nda", "done"] as const).map((s, i) => (
              <li key={s} className={cn("flex flex-1 items-center gap-2", step === s ? "font-medium" : "text-muted-foreground")} aria-current={step === s ? "step" : undefined}>
                <span className={cn("flex size-5 items-center justify-center rounded-full border text-[0.65rem]", step === s && "border-foreground bg-foreground text-background")}>{i + 1}</span>
                {["Request", "NDA", "Review"][i]}
                {i < 2 ? <span className="h-px flex-1 bg-border" /> : null}
              </li>
            ))}
          </ol>
          {step === "message" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                requestAccess.mutate();
              }}
            >
              <DialogHeader>
                <DialogTitle>Request private access</DialogTitle>
                <DialogDescription>Introduce yourself to {listing.agent.name}. Verified buyers typically hear back within a day.</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="pa-message">Message</Label>
                <Textarea id="pa-message" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} required />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={requestAccess.isPending || message.trim().length < 5}>
                  {requestAccess.isPending ? <Loader2Icon className="animate-spin" /> : null}
                  Continue to NDA
                </Button>
              </DialogFooter>
            </form>
          ) : step === "nda" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                sign.mutate();
              }}
            >
              <DialogHeader>
                <DialogTitle>Mutual non-disclosure agreement</DialogTitle>
                <DialogDescription>Please read and sign electronically.</DialogDescription>
              </DialogHeader>
              <div tabIndex={0} aria-label="NDA text" className="max-h-52 space-y-3 overflow-y-auto rounded-lg border bg-secondary/40 p-4 text-xs leading-relaxed text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">
                <p className="font-medium text-foreground">Between Aurum Estates (on behalf of the Owner) and {user?.name ?? "the Recipient"}, regarding the property marketed as “{listing.title.replace(/^Private Exclusive · /, "")}”.</p>
                {NDA.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 accent-[var(--gold)]" />
                I have read and agree to the terms above.
              </label>
              <div className="space-y-2">
                <Label htmlFor="pa-signature">Type your full legal name to sign</Label>
                <Input id="pa-signature" value={signature} onChange={(e) => setSignature(e.target.value)} className="font-serif text-lg italic" autoComplete="name" />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={!agreed || signature.trim().length < 3 || sign.isPending}>
                  {sign.isPending ? <Loader2Icon className="animate-spin" /> : <FileSignatureIcon />}
                  Sign NDA
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="py-4 text-center">
              <CheckCircle2Icon className="mx-auto size-10 text-success" />
              <DialogTitle className="mt-4">Request received</DialogTitle>
              <DialogDescription className="mx-auto mt-2 max-w-sm">
                Your NDA is on file. {listing.agent.name} will review your request — you&apos;ll be notified the moment the full portfolio is unlocked.
              </DialogDescription>
              <Button className="mt-6" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

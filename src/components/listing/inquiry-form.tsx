"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { CheckCircle2Icon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name"),
  email: z.string().trim().email("Enter a valid email"),
  phone: z
    .string()
    .trim()
    .regex(/^[+()\d\s.-]{7,20}$/, "Enter a valid phone number")
    .or(z.literal(""))
    .optional(),
  message: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(1000),
});
type Values = z.infer<typeof schema>;

export function InquiryForm({ listingId, listingTitle, agentFirstName }: { listingId: string; listingTitle: string; agentFirstName: string }) {
  const { data: user } = useSession();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", phone: "", message: `I'd like more information about ${listingTitle}.` },
  });
  useEffect(() => {
    if (user && !form.getValues("email")) form.reset({ ...form.getValues(), name: user.name, email: user.email });
  }, [user, form]);

  const m = useMutation({
    mutationFn: (v: Values) => api.listings.inquire(listingId, { ...v, phone: v.phone || undefined }),
    onSuccess: () => toast.success(`Message sent to ${agentFirstName}`, { description: "Expect a reply within the hour during business days." }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const e = form.formState.errors;

  if (m.isSuccess) {
    return (
      <div className="flex items-start gap-3 rounded-lg bg-success/10 p-4 text-sm" role="status">
        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-success" />
        <p>
          Thank you — {agentFirstName} will be in touch shortly. <button className="underline underline-offset-4" onClick={() => m.reset()}>Send another</button>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-3" noValidate aria-label={`Contact ${agentFirstName}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="inq-name">Name</Label>
          <Input id="inq-name" autoComplete="name" aria-invalid={!!e.name} {...form.register("name")} />
          {e.name ? <p className="text-xs text-destructive">{e.name.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inq-phone">Phone (optional)</Label>
          <Input id="inq-phone" type="tel" autoComplete="tel" aria-invalid={!!e.phone} {...form.register("phone")} />
          {e.phone ? <p className="text-xs text-destructive">{e.phone.message}</p> : null}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="inq-email">Email</Label>
        <Input id="inq-email" type="email" autoComplete="email" aria-invalid={!!e.email} {...form.register("email")} />
        {e.email ? <p className="text-xs text-destructive">{e.email.message}</p> : null}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="inq-message">Message</Label>
        <Textarea id="inq-message" rows={3} aria-invalid={!!e.message} {...form.register("message")} />
        {e.message ? <p className="text-xs text-destructive">{e.message.message}</p> : null}
      </div>
      <Button type="submit" variant="outline" className="w-full" disabled={m.isPending}>
        {m.isPending ? <Loader2Icon className="animate-spin" /> : null}
        Contact {agentFirstName}
      </Button>
    </form>
  );
}

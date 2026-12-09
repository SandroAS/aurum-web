"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ArrowRightIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserAvatar } from "@/components/ui/avatar";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_LABEL } from "@/lib/auth/constants";
import { safeNextPath } from "@/lib/auth/session";
import { qk } from "@/lib/query-keys";

const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type Values = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  async function login(values: Values) {
    setPending(values.email);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values) });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Sign in failed");
      await qc.invalidateQueries({ queryKey: qk.session });
      const next = safeNextPath(params.get("next"));
      toast.success(`Welcome back, ${json.user.name.split(" ")[0]}`);
      router.push(next ?? json.home);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sign in failed");
      setPending(null);
    }
  }

  return (
    <div>
      <p className="eyebrow">Welcome</p>
      <h1 className="mt-3 font-serif text-4xl">Sign in to Aurum</h1>
      {params.get("expired") ? <p className="mt-2 text-sm text-warning">Your session expired. Please sign in again.</p> : null}
      <form onSubmit={form.handleSubmit(login)} className="mt-8 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!form.formState.errors.email} {...form.register("email")} />
          {form.formState.errors.email ? <p className="text-xs text-destructive">{form.formState.errors.email.message}</p> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!form.formState.errors.password} {...form.register("password")} />
          {form.formState.errors.password ? <p className="text-xs text-destructive">{form.formState.errors.password.message}</p> : null}
        </div>
        <Button type="submit" className="w-full" size="lg" disabled={!!pending}>
          {pending && pending === form.getValues("email") ? <Loader2Icon className="animate-spin" /> : null}
          Sign in
        </Button>
      </form>

      <div className="mt-10">
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <p className="text-[0.7rem] uppercase tracking-[0.22em] text-muted-foreground">One-click demo accounts</p>
          <span className="h-px flex-1 bg-border" />
        </div>
        <ul className="mt-5 space-y-2">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <button
                type="button"
                data-testid={`demo-${a.email.split("@")[0]}`}
                disabled={!!pending}
                onClick={() => login({ email: a.email, password: DEMO_PASSWORD })}
                className="group flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left transition-all hover:border-gold/60 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
              >
                <UserAvatar name={a.name} className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {a.name}
                    <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[0.6rem] uppercase tracking-wider text-gold-strong">{ROLE_LABEL[a.role]}</span>
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{a.blurb}</span>
                </span>
                {pending === a.email ? <Loader2Icon className="size-4 animate-spin" /> : <ArrowRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Password for all demo users: <code className="rounded bg-muted px-1.5 py-0.5">{DEMO_PASSWORD}</code>
        </p>
      </div>
    </div>
  );
}

"use client";

import type { UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { CONTINGENCIES, CONTINGENCY_LABEL, type OfferFormValues } from "@/lib/schemas/offer";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}

/** Offer terms inputs shared by "Make an offer" and the counter-offer dialogs. */
export function OfferTermsFields({
  form,
  sections = ["price", "financing", "terms", "message"],
  listPriceCents,
}: {
  form: UseFormReturn<OfferFormValues>;
  sections?: ("price" | "financing" | "terms" | "message")[];
  listPriceCents?: number | null;
}) {
  const { register, formState, watch, setValue } = form;
  const e = formState.errors;
  const amount = watch("amount");
  const financing = watch("financing");
  const contingencies = watch("contingencies") ?? [];
  const pctOfList = listPriceCents && amount ? (amount * 100) / listPriceCents : null;

  return (
    <div className="space-y-5">
      {sections.includes("price") ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="offer-amount">Offer price (USD)</Label>
            <Input id="offer-amount" type="number" inputMode="numeric" step={1000} aria-invalid={!!e.amount} {...register("amount", { valueAsNumber: true })} />
            {pctOfList ? <p className="text-xs text-muted-foreground">{(pctOfList * 100).toFixed(1)}% of list price</p> : null}
            <FieldError message={e.amount?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="offer-earnest">Earnest money (USD)</Label>
            <Input id="offer-earnest" type="number" inputMode="numeric" step={1000} aria-invalid={!!e.earnest_money} {...register("earnest_money", { valueAsNumber: true })} />
            {amount ? <p className="text-xs text-muted-foreground">Typical: {formatMoney(Math.round(amount * 0.03) * 100)} (3%)</p> : null}
            <FieldError message={e.earnest_money?.message} />
          </div>
        </div>
      ) : null}

      {sections.includes("financing") ? (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Financing</legend>
            <RadioGroup
              value={financing}
              onValueChange={(v) => {
                setValue("financing", v as "CASH" | "MORTGAGE", { shouldValidate: formState.isSubmitted });
                if (v === "CASH") {
                  setValue("down_payment_pct", 100);
                  setValue(
                    "contingencies",
                    contingencies.filter((c) => c !== "FINANCING"),
                  );
                }
              }}
              className="grid grid-cols-2 gap-3"
            >
              {(["CASH", "MORTGAGE"] as const).map((f) => (
                <Label
                  key={f}
                  htmlFor={`fin-${f}`}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal transition-colors", financing === f && "border-gold bg-gold-soft/40")}
                >
                  <RadioGroupItem id={`fin-${f}`} value={f} />
                  <span>
                    <span className="block font-medium">{f === "CASH" ? "All cash" : "Mortgage"}</span>
                    <span className="block text-xs text-muted-foreground">{f === "CASH" ? "Strongest position" : "Jumbo financing"}</span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </fieldset>
          {financing === "MORTGAGE" ? (
            <div className="space-y-2">
              <Label htmlFor="offer-dp">Down payment (%)</Label>
              <Input id="offer-dp" type="number" min={0} max={100} aria-invalid={!!e.down_payment_pct} {...register("down_payment_pct", { valueAsNumber: true })} />
              <FieldError message={e.down_payment_pct?.message} />
            </div>
          ) : null}
        </div>
      ) : null}

      {sections.includes("terms") ? (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Contingencies</legend>
            <div className="grid grid-cols-2 gap-2">
              {CONTINGENCIES.map((c) => {
                const disabled = c === "FINANCING" && financing === "CASH";
                const checked = contingencies.includes(c);
                return (
                  <Label key={c} htmlFor={`cont-${c}`} className={cn("flex items-center gap-2.5 rounded-md border p-2.5 font-normal", disabled && "opacity-50")}>
                    <Checkbox
                      id={`cont-${c}`}
                      checked={checked}
                      disabled={disabled}
                      onCheckedChange={(v) =>
                        setValue("contingencies", v ? [...contingencies, c] : contingencies.filter((x) => x !== c), { shouldValidate: formState.isSubmitted })
                      }
                    />
                    {CONTINGENCY_LABEL[c]}
                  </Label>
                );
              })}
            </div>
            <FieldError message={e.contingencies?.message} />
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="offer-close">Closing date</Label>
            <Input id="offer-close" type="date" aria-invalid={!!e.closing_date} {...register("closing_date")} />
            <FieldError message={e.closing_date?.message} />
          </div>
        </div>
      ) : null}

      {sections.includes("message") ? (
        <div className="space-y-2">
          <Label htmlFor="offer-message">Note to the other party</Label>
          <Textarea id="offer-message" rows={3} placeholder="Share context that strengthens your terms…" {...register("message")} />
          <FieldError message={e.message?.message} />
        </div>
      ) : null}
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, type FieldErrors, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  Loader2Icon,
  SaveIcon,
} from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import type { Listing } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { LISTING_STATUS, PROPERTY_TYPE_LABEL } from "@/lib/labels";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { ChipGroup } from "./chip-group";
import { ListingInsights } from "./listing-insights";
import {
  AMENITY_OPTIONS,
  FEATURE_OPTIONS,
  STEP_FIELDS,
  VIEW_OPTIONS,
  fromListing,
  listingFormSchema,
  toListingInput,
  type ListingFormValues,
} from "./listing-schema";
import { MediaManager } from "./media-manager";
import { PublishPanel } from "./publish-panel";

const LocationMap = dynamic(() => import("./location-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-72 rounded-xl" />,
});

const STEPS = [
  "Basics",
  "Details",
  "Location",
  "Features",
  "Media",
  "Publish",
] as const;

function Field({
  label,
  id,
  error,
  children,
  hint,
  className,
}: {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function NumberField({
  form,
  name,
  label,
  hint,
  step = 1,
}: {
  form: UseFormReturn<ListingFormValues>;
  name: keyof ListingFormValues;
  label: string;
  hint?: string;
  step?: number;
}) {
  const err = (form.formState.errors as FieldErrors<ListingFormValues>)[name]
    ?.message;
  return (
    <Field
      label={label}
      id={`f-${name}`}
      error={err as string | undefined}
      hint={hint}
    >
      <Input
        id={`f-${name}`}
        type="number"
        step={step}
        inputMode="numeric"
        aria-invalid={!!err}
        {...form.register(name, { valueAsNumber: true })}
      />
    </Field>
  );
}

function Stepper({
  step,
  maxStep,
  onGo,
}: {
  step: number;
  maxStep: number;
  onGo: (i: number) => void;
}) {
  return (
    <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Listing steps">
      {STEPS.map((s, i) => {
        const done = i < step;
        const reachable = i <= maxStep;
        return (
          <li key={s} className="min-w-[110px] flex-1">
            <button
              type="button"
              disabled={!reachable}
              onClick={() => onGo(i)}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "group w-full text-left disabled:cursor-not-allowed disabled:opacity-50",
              )}
            >
              <span
                className={cn(
                  "block h-1 rounded-full transition-colors",
                  i <= step ? "bg-gold" : "bg-border",
                )}
              />
              <span className="mt-2 flex items-center gap-1.5 text-xs">
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full border text-[0.65rem]",
                    i === step && "border-gold text-gold-strong",
                    done && "border-gold bg-gold text-ink",
                  )}
                >
                  {done ? <CheckIcon className="size-3" /> : i + 1}
                </span>
                <span
                  className={cn(
                    i === step
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {s}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function ListingEditor({
  listingId,
  initialTab = "edit",
  initialStep = 0,
}: {
  listingId?: string;
  initialTab?: "edit" | "insights";
  initialStep?: number;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const listingQ = useQuery({
    queryKey: qk.listing(listingId ?? "new"),
    queryFn: () => api.listings.get(listingId!),
    enabled: !!listingId,
  });
  const listing = listingQ.data;

  if (listingId && listingQ.isError)
    return (
      <ErrorState error={listingQ.error} onRetry={() => listingQ.refetch()} />
    );
  if (listingId && !listing)
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-[480px] rounded-xl" />
      </div>
    );

  const header = (
    <PageHeader
      eyebrow={listing ? "Edit listing" : "New listing"}
      title={listing?.title ?? "Create a listing"}
      description={
        listing ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge map={LISTING_STATUS} value={listing.status} />{" "}
            {listing.address.neighborhood} · {formatMoney(listing.price_cents)}
          </span>
        ) : (
          "Six short steps from draft to market. You can save and come back at any time."
        )
      }
      actions={
        <Button asChild variant="ghost">
          <Link href="/agent/listings">
            <ArrowLeftIcon /> All listings
          </Link>
        </Button>
      }
    />
  );

  if (!listing) {
    return (
      <div>
        {header}
        <Wizard
          key="new"
          initialStep={0}
          onSaved={(l) => {
            qc.setQueryData(qk.listing(l.id), l);
            void qc.invalidateQueries({ queryKey: ["agent", "listings"] });
            router.replace(`/agent/listings/${l.id}?step=4`);
          }}
        />
      </div>
    );
  }

  return (
    <div>
      {header}
      <Tabs defaultValue={initialTab}>
        <TabsList>
          <TabsTrigger value="edit">Edit</TabsTrigger>
          <TabsTrigger value="insights">Insights</TabsTrigger>
        </TabsList>
        <TabsContent value="edit" className="mt-6">
          <Wizard
            key={listing.id}
            listing={listing}
            initialStep={initialStep}
            onSaved={(l) => qc.setQueryData(qk.listing(l.id), l)}
          />
        </TabsContent>
        <TabsContent value="insights" className="mt-6">
          <ListingInsights listing={listing} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Wizard({
  listing,
  initialStep,
  onSaved,
}: {
  listing?: Listing;
  initialStep: number;
  onSaved: (l: Listing) => void;
}) {
  const qc = useQueryClient();
  const [step, setStep] = useState(Math.min(initialStep, listing ? 5 : 3));
  const [maxStep, setMaxStep] = useState(listing ? 5 : 0);
  const form = useForm<ListingFormValues>({
    resolver: zodResolver(listingFormSchema),
    defaultValues: fromListing(listing),
    mode: "onTouched",
  });
  const e = form.formState.errors;

  const save = useMutation({
    mutationFn: (v: ListingFormValues) =>
      listing
        ? api.agent.updateListing(listing.id, toListingInput(v))
        : api.agent.createListing(toListingInput(v)),
    onSuccess: (l) => {
      toast.success(
        listing ? "Changes saved" : "Draft created — now add media",
      );
      form.reset(fromListing(l));
      void qc.invalidateQueries({ queryKey: ["agent", "listings"] });
      onSaved(l);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  async function next() {
    const fields = STEP_FIELDS[step];
    if (fields && !(await form.trigger(fields))) return;
    if (step === 3) {
      const ok = await form.trigger();
      if (!ok) {
        const firstBad = STEP_FIELDS.findIndex((fs) =>
          fs.some((f) => form.getFieldState(f).invalid),
        );
        if (firstBad >= 0) setStep(firstBad);
        return;
      }
      if (!listing || form.formState.isDirty) {
        const saved = await save
          .mutateAsync(form.getValues())
          .catch(() => null);
        if (!saved) return;
        if (!listing) return; // parent navigates to the saved listing at the Media step
      }
    }
    const n = Math.min(STEPS.length - 1, step + 1);
    setStep(n);
    setMaxStep((m) => Math.max(m, n));
  }

  const lat = form.watch("lat");
  const lng = form.watch("lng");

  return (
    <div className="space-y-8">
      <Stepper step={step} maxStep={maxStep} onGo={setStep} />
      <Card>
        <CardContent className="p-6 md:p-8">
          {step <= 3 ? (
            <form
              id="listing-wizard-form"
              onSubmit={(ev) => {
                ev.preventDefault();
                void next();
              }}
              noValidate
            >
              {step === 0 ? (
                <div className="grid gap-5 md:grid-cols-2">
                  <Field
                    label="Title"
                    id="f-title"
                    error={e.title?.message}
                    className="md:col-span-2"
                  >
                    <Input
                      id="f-title"
                      placeholder="The Roxbury Residence"
                      aria-invalid={!!e.title}
                      {...form.register("title")}
                    />
                  </Field>
                  <Field
                    label="Headline"
                    id="f-headline"
                    error={e.headline?.message}
                    hint="One evocative line shown on cards and the hero."
                    className="md:col-span-2"
                  >
                    <Input
                      id="f-headline"
                      aria-invalid={!!e.headline}
                      {...form.register("headline")}
                    />
                  </Field>
                  <Field
                    label="Description"
                    id="f-description"
                    error={e.description?.message}
                    className="md:col-span-2"
                  >
                    <Textarea
                      id="f-description"
                      rows={6}
                      {...form.register("description")}
                    />
                  </Field>
                  <Field label="Listing type" id="f-kind">
                    <Select
                      value={form.watch("kind")}
                      onValueChange={(v) =>
                        form.setValue("kind", v as "SALE" | "LEASE", {
                          shouldDirty: true,
                        })
                      }
                    >
                      <SelectTrigger id="f-kind">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SALE">For sale</SelectItem>
                        <SelectItem value="LEASE">For lease</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field
                    label="Visibility"
                    id="f-visibility"
                    hint="Private exclusives show a teaser until a client signs an NDA and you approve access."
                  >
                    <Select
                      value={form.watch("visibility")}
                      onValueChange={(v) =>
                        form.setValue(
                          "visibility",
                          v as "PUBLIC" | "PRIVATE_EXCLUSIVE",
                          { shouldDirty: true },
                        )
                      }
                    >
                      <SelectTrigger id="f-visibility">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PUBLIC">Public</SelectItem>
                        <SelectItem value="PRIVATE_EXCLUSIVE">
                          Private exclusive
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Property type" id="f-type">
                    <Select
                      value={form.watch("property_type")}
                      onValueChange={(v) =>
                        form.setValue(
                          "property_type",
                          v as ListingFormValues["property_type"],
                          { shouldDirty: true },
                        )
                      }
                    >
                      <SelectTrigger id="f-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(PROPERTY_TYPE_LABEL).map(([k, v]) => (
                          <SelectItem key={k} value={k}>
                            {v}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <NumberField
                    form={form}
                    name="price"
                    label={
                      form.watch("kind") === "LEASE"
                        ? "Monthly rent (USD)"
                        : "List price (USD)"
                    }
                    step={1000}
                  />
                </div>
              ) : null}

              {step === 1 ? (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <NumberField form={form} name="beds" label="Bedrooms" />
                  <NumberField form={form} name="baths" label="Full baths" />
                  <NumberField
                    form={form}
                    name="half_baths"
                    label="Half baths"
                  />
                  <NumberField
                    form={form}
                    name="interior_sqft"
                    label="Interior (sq ft)"
                  />
                  <NumberField
                    form={form}
                    name="lot_sqft"
                    label="Lot (sq ft)"
                    hint="Optional"
                  />
                  <NumberField
                    form={form}
                    name="year_built"
                    label="Year built"
                    hint="Optional"
                  />
                  <NumberField
                    form={form}
                    name="parking"
                    label="Parking spaces"
                    hint="Optional"
                  />
                  <NumberField
                    form={form}
                    name="hoa_monthly"
                    label="HOA / month (USD)"
                    hint="Optional"
                  />
                  <NumberField
                    form={form}
                    name="tax_yearly"
                    label="Property tax / year (USD)"
                    hint="Optional"
                  />
                </div>
              ) : null}

              {step === 2 ? (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Street address"
                      id="f-line1"
                      error={e.line1?.message}
                      className="sm:col-span-2"
                    >
                      <Input
                        id="f-line1"
                        autoComplete="street-address"
                        aria-invalid={!!e.line1}
                        {...form.register("line1")}
                      />
                    </Field>
                    <Field
                      label="Neighborhood"
                      id="f-neighborhood"
                      error={e.neighborhood?.message}
                    >
                      <Input
                        id="f-neighborhood"
                        aria-invalid={!!e.neighborhood}
                        {...form.register("neighborhood")}
                      />
                    </Field>
                    <Field label="City" id="f-city" error={e.city?.message}>
                      <Input
                        id="f-city"
                        aria-invalid={!!e.city}
                        {...form.register("city")}
                      />
                    </Field>
                    <Field label="State" id="f-state" error={e.state?.message}>
                      <Input
                        id="f-state"
                        maxLength={2}
                        aria-invalid={!!e.state}
                        {...form.register("state")}
                      />
                    </Field>
                    <Field label="ZIP" id="f-zip" error={e.zip?.message}>
                      <Input
                        id="f-zip"
                        inputMode="numeric"
                        aria-invalid={!!e.zip}
                        {...form.register("zip")}
                      />
                    </Field>
                    <NumberField
                      form={form}
                      name="lat"
                      label="Latitude"
                      step={0.00001}
                    />
                    <NumberField
                      form={form}
                      name="lng"
                      label="Longitude"
                      step={0.00001}
                    />
                  </div>
                  <div className="space-y-2">
                    <LocationMap
                      lat={lat}
                      lng={lng}
                      onChange={(la, ln) => {
                        form.setValue("lat", la, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        form.setValue("lng", ln, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Click the map or drag the pin to set the exact location.
                      Private exclusives are shown to clients at neighborhood
                      precision.
                    </p>
                  </div>
                </div>
              ) : null}

              {step === 3 ? (
                <div className="space-y-8">
                  <ChipGroup
                    label="Features"
                    options={FEATURE_OPTIONS}
                    value={form.watch("features")}
                    onChange={(v) =>
                      form.setValue("features", v, { shouldDirty: true })
                    }
                  />
                  <ChipGroup
                    label="Amenities"
                    options={AMENITY_OPTIONS}
                    value={form.watch("amenities")}
                    onChange={(v) =>
                      form.setValue("amenities", v, { shouldDirty: true })
                    }
                  />
                  <ChipGroup
                    label="Views"
                    options={VIEW_OPTIONS}
                    value={form.watch("views")}
                    onChange={(v) =>
                      form.setValue("views", v, { shouldDirty: true })
                    }
                  />
                </div>
              ) : null}
            </form>
          ) : null}
          {step === 4 && listing ? <MediaManager listing={listing} /> : null}
          {step === 5 && listing ? <PublishPanel listing={listing} /> : null}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-6">
            <Button
              type="button"
              variant="ghost"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeftIcon /> Back
            </Button>
            <div className="flex gap-2">
              {listing && step <= 3 ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={save.isPending || !form.formState.isDirty}
                  onClick={form.handleSubmit(
                    (v) => save.mutate(v),
                    () => toast.error("Some fields need attention"),
                  )}
                >
                  <SaveIcon /> Save changes
                </Button>
              ) : null}
              {step < STEPS.length - 1 ? (
                <Button
                  type="button"
                  onClick={() => void next()}
                  disabled={save.isPending}
                >
                  {save.isPending ? (
                    <Loader2Icon className="animate-spin" />
                  ) : null}
                  {step === 3 && !listing
                    ? "Create draft & add media"
                    : `Next: ${STEPS[step + 1]}`}
                  <ArrowRightIcon />
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

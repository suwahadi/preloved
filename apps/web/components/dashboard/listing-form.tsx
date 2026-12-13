"use client";

import { conditionLabels, genderLabels, productConditions, productGenders } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { filterPillClass } from "@/components/ui/filter-pills";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { NumberField } from "@/components/ui/number-field";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { ListingMasters } from "@/lib/api/masters";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { useImageSelection } from "@/lib/hooks/use-image-selection";
import { useUploadQueue } from "@/lib/hooks/use-upload-queue";
import { progressFetch } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { type BrandChoice, BrandPicker } from "./brand-picker";
import { NewListingPhotos } from "./new-listing-photos";

export type ListingDraft = {
  title: string;
  description: string;
  category_id: string;
  brand: BrandChoice | null;
  gender: string;
  style_ids: string[];
  size_id: string;
  color_id: string;
  condition: string;
  price: string;
  original_price: string;
  shipping_cost: string;
  weight_grams: string;
  is_negotiable: boolean;
  min_offer_price: string;
};

export const emptyListingDraft: ListingDraft = {
  title: "",
  description: "",
  category_id: "",
  brand: null,
  gender: "",
  style_ids: [],
  size_id: "",
  color_id: "",
  condition: "",
  price: "",
  original_price: "",
  shipping_cost: "0",
  weight_grams: "",
  is_negotiable: true,
  min_offer_price: "",
};

function toInt(value: string): number | null {
  const digits = value.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}

function buildPayload(draft: ListingDraft) {
  return {
    title: draft.title,
    description: draft.description,
    category_id: draft.category_id,
    brand_id: draft.brand?.id ?? "",
    gender: draft.gender as (typeof productGenders)[number],
    style_ids: draft.style_ids,
    size_id: draft.size_id,
    color_id: draft.color_id,
    condition: draft.condition as (typeof productConditions)[number],
    price: toInt(draft.price) ?? 0,
    original_price: toInt(draft.original_price),
    shipping_cost: toInt(draft.shipping_cost) ?? 0,
    weight_grams: toInt(draft.weight_grams),
    is_negotiable: draft.is_negotiable,
    min_offer_price: draft.is_negotiable ? toInt(draft.min_offer_price) : null,
  };
}

export function ListingForm({
  masters,
  initial,
  productId,
  locked,
  maxImages = 10,
}: {
  masters: ListingMasters;
  initial: ListingDraft;
  productId: string | null;
  locked?: boolean;
  maxImages?: number;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<ListingDraft>(initial);
  const toast = useToast();
  const photos = useImageSelection(maxImages);
  const queue = useUploadQueue();
  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const sizeGroup = useMemo(() => {
    for (const parent of masters.categories) {
      const child = parent.children.find((item) => item.id === draft.category_id);
      if (child) return child.size_group;
    }
    return null;
  }, [masters.categories, draft.category_id]);
  const sizeOptions = masters.sizes.filter((size) => size.size_group === sizeGroup);

  const save = useAction(
    async () => {
      const payload = buildPayload(draft);
      if (productId) return unwrap(api.products[":id"].$patch({ param: { id: productId }, json: payload }));
      return unwrap(api.products.$post({ json: payload }));
    },
    { errorToast: "unlessFieldErrors" },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await save.run();
    if (!result) return;
    if (productId) {
      toast.success(copy.listingForm.saved);
      router.refresh();
      return;
    }
    const createdId = result.data.id;
    if (photos.items.length > 0) {
      const outcome = await queue.run(photos.items, (file, onProgress) =>
        unwrap(
          api.products[":id"].images.$post(
            { param: { id: createdId }, form: { file } },
            { fetch: progressFetch(onProgress) },
          ),
        ),
      );
      if (outcome.failed.length > 0) toast.error(copy.listingForm.photosPartial(outcome.failed.length));
    }
    router.push(`/dashboard/products/${createdId}/edit?created=1`);
  }

  const busy = save.pending || queue.running;

  function toggleStyle(id: string, checked: boolean) {
    setDraft((current) => {
      const next = checked
        ? [...new Set([...current.style_ids, id])].slice(0, 3)
        : current.style_ids.filter((value) => value !== id);
      return { ...current, style_ids: next };
    });
  }

  const errors = save.fieldErrors;
  const hasFieldErrors = Object.keys(errors).length > 0;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      {hasFieldErrors && save.error ? <Alert variant="error">{save.error}</Alert> : null}
      <fieldset disabled={locked || busy} className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">{copy.listingForm.basicsTitle}</h2>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <FormField
              id="listing-title"
              label={copy.listingForm.title}
              hint={copy.listingForm.titleHint}
              maxLength={180}
              value={draft.title}
              onChange={(event) => set("title", event.target.value)}
              error={errors.title}
            />
            <TextareaField
              id="listing-description"
              label={copy.listingForm.description}
              hint={copy.listingForm.descriptionHint}
              rows={6}
              maxLength={5000}
              value={draft.description}
              onChange={(event) => set("description", event.target.value)}
              error={errors.description}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">{copy.listingForm.detailsTitle}</h2>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="listing-category">{copy.listingForm.category}</Label>
              <select
                id="listing-category"
                value={draft.category_id}
                aria-invalid={errors.category_id ? true : undefined}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, category_id: event.target.value, size_id: "" }))
                }
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{copy.listingForm.chooseCategory}</option>
                {masters.categories.map((parent) => (
                  <optgroup key={parent.id} label={parent.name}>
                    {parent.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {errors.category_id ? <p className="text-sm text-destructive">{errors.category_id}</p> : null}
            </div>
            <BrandPicker
              value={draft.brand}
              onChange={(brand) => set("brand", brand)}
              error={errors.brand_id}
            />
            <SelectField
              id="listing-size"
              label={copy.listingForm.size}
              placeholder={
                draft.category_id ? copy.listingForm.chooseSize : copy.listingForm.chooseCategoryFirst
              }
              disabled={!draft.category_id}
              value={draft.size_id}
              options={sizeOptions.map((size) => ({ value: size.id, label: size.label }))}
              onChange={(event) => set("size_id", event.target.value)}
              error={errors.size_id}
            />
            <SelectField
              id="listing-gender"
              label={copy.listingForm.gender}
              placeholder={copy.listingForm.chooseGender}
              value={draft.gender}
              options={productGenders.map((gender) => ({ value: gender, label: genderLabels[gender] }))}
              onChange={(event) => set("gender", event.target.value)}
              error={errors.gender}
            />
            <SelectField
              id="listing-condition"
              label={copy.listingForm.condition}
              placeholder={copy.listingForm.chooseCondition}
              value={draft.condition}
              options={productConditions.map((condition) => ({
                value: condition,
                label: conditionLabels[condition],
              }))}
              onChange={(event) => set("condition", event.target.value)}
              error={errors.condition}
            />
            <SelectField
              id="listing-color"
              label={copy.listingForm.color}
              placeholder={copy.listingForm.chooseColor}
              value={draft.color_id}
              options={masters.colors.map((color) => ({ value: color.id, label: color.name }))}
              onChange={(event) => set("color_id", event.target.value)}
              error={errors.color_id}
            />
            <fieldset className="flex flex-col gap-2 sm:col-span-2">
              <legend className="pb-1 text-sm font-medium">{copy.listingForm.styles}</legend>
              <div className="flex flex-wrap gap-2">
                {masters.styles.map((style) => {
                  const checked = draft.style_ids.includes(style.id);
                  return (
                    <label
                      key={style.id}
                      className={cn(
                        filterPillClass(checked),
                        "relative inline-flex min-h-10 items-center px-4 has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                      )}
                    >
                      <span>{style.name}</span>
                      <input
                        id={`style-${style.id}`}
                        type="checkbox"
                        className="absolute inset-0 cursor-pointer appearance-none rounded-full outline-none disabled:cursor-not-allowed"
                        checked={checked}
                        disabled={!checked && draft.style_ids.length >= 3}
                        onChange={(event) => toggleStyle(style.id, event.target.checked)}
                      />
                    </label>
                  );
                })}
              </div>
              {errors.style_ids ? <p className="text-sm text-destructive">{errors.style_ids}</p> : null}
            </fieldset>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">{copy.listingForm.priceTitle}</h2>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <NumberField
              id="listing-price"
              label={copy.listingForm.price}
              prefix={copy.listingForm.rupiahPrefix}
              value={draft.price}
              onChange={(value) => set("price", value)}
              error={errors.price}
            />
            <NumberField
              id="listing-original-price"
              label={copy.listingForm.originalPrice}
              prefix={copy.listingForm.rupiahPrefix}
              value={draft.original_price}
              onChange={(value) => set("original_price", value)}
              error={errors.original_price}
            />
            <NumberField
              id="listing-shipping"
              label={copy.listingForm.shippingCost}
              prefix={copy.listingForm.rupiahPrefix}
              value={draft.shipping_cost}
              onChange={(value) => set("shipping_cost", value)}
              error={errors.shipping_cost}
            />
            <NumberField
              id="listing-weight"
              label={copy.listingForm.weight}
              suffix={copy.listingForm.gramSuffix}
              value={draft.weight_grams}
              onChange={(value) => set("weight_grams", value)}
              error={errors.weight_grams}
            />
            <Checkbox
              id="listing-negotiable"
              className="sm:col-span-2"
              label={copy.listingForm.negotiable}
              checked={draft.is_negotiable}
              onChange={(event) => set("is_negotiable", event.target.checked)}
            />
            {draft.is_negotiable ? (
              <NumberField
                id="listing-min-offer"
                label={copy.listingForm.minOffer}
                prefix={copy.listingForm.rupiahPrefix}
                value={draft.min_offer_price}
                onChange={(value) => set("min_offer_price", value)}
                error={errors.min_offer_price}
              />
            ) : null}
          </CardContent>
        </Card>
        {productId ? null : (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold">{copy.listingForm.photosTitle}</h2>
            </CardHeader>
            <CardContent>
              <NewListingPhotos
                selection={photos}
                maxImages={maxImages}
                queueItems={queue.items}
                disabled={Boolean(locked) || busy}
              />
            </CardContent>
          </Card>
        )}
      </fieldset>
      {hasFieldErrors && save.error ? <Alert variant="error">{save.error}</Alert> : null}
      <div className="sticky bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <Button type="submit" className="w-full sm:w-auto" disabled={locked || busy || photos.preparing}>
          {queue.running
            ? copy.listingForm.savingWithPhotos
            : save.pending
              ? copy.common.saving
              : productId
                ? copy.listingForm.saveChanges
                : copy.listingForm.saveDraft}
        </Button>
      </div>
    </form>
  );
}

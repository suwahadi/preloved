"use client";

import { ImageIcon, ImageUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { TextareaField } from "@/components/ui/select-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { BatchProgress, UploadIssues } from "@/components/upload/upload-ui";
import { api } from "@/lib/api/client";
import { expectOk, unwrap } from "@/lib/api/errors";
import { refreshHeroSlidesCache } from "@/lib/cache-actions";
import { copy } from "@/lib/copy";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { IMAGE_ACCEPT, ImageFileError, prepareImage, progressFetch } from "@/lib/upload";

export type HeroSlideItem = {
  id: string;
  heading: string;
  body: string | null;
  button_label: string | null;
  button_href: string | null;
  is_active: boolean;
  sort_order: number;
  image_url: string | null;
};

type Values = {
  heading: string;
  body: string;
  buttonLabel: string;
  buttonHref: string;
  sortOrder: string;
  isActive: boolean;
};

const text = adminCopy.heroSlides;

function valuesOf(slide: HeroSlideItem | null, nextOrder: number): Values {
  return {
    heading: slide?.heading ?? "",
    body: slide?.body ?? "",
    buttonLabel: slide?.button_label ?? "",
    buttonHref: slide?.button_href ?? "",
    sortOrder: String(slide?.sort_order ?? nextOrder),
    isActive: slide?.is_active ?? true,
  };
}

function bodyOf(values: Values) {
  const order = Number(values.sortOrder);
  return {
    heading: values.heading.trim(),
    body: values.body.trim() || null,
    button_label: values.buttonLabel.trim() || null,
    button_href: values.buttonHref.trim() || null,
    is_active: values.isActive,
    sort_order: Number.isInteger(order) && order >= 0 ? order : 0,
  };
}

function SlideThumb({ slide, className }: { slide: HeroSlideItem; className: string }) {
  if (!slide.image_url) {
    return (
      <span
        aria-hidden="true"
        className={`${className} flex items-center justify-center bg-muted text-muted-foreground`}
      >
        <ImageIcon className="size-5" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <img src={slide.image_url} alt={text.imageOf(slide.heading)} className={`${className} object-cover`} />
  );
}

function SlideImageField({ slide, onSaved }: { slide: HeroSlideItem; onSaved: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(slide.image_url);
  const [percent, setPercent] = useState<number | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const upload = useAction(
    async (file: File) =>
      unwrap(
        api.admin["hero-slides"][":id"].image.$put(
          { param: { id: slide.id }, form: { file } },
          { fetch: progressFetch(setPercent) },
        ),
      ),
    { successToast: text.imageSaved, errorToast: true },
  );

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setIssue(null);
    let prepared: File;
    try {
      prepared = await prepareImage(file);
    } catch (error) {
      setIssue(error instanceof ImageFileError ? error.message : copy.upload.unreadable(file.name));
      return;
    }
    setPercent(0);
    const result = await upload.run(prepared);
    setPercent(null);
    if (result) {
      setUrl(result.data.image_url);
      await onSaved();
    }
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
      <legend className="px-1 text-sm font-medium">{text.image}</legend>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <SlideThumb
          slide={{ ...slide, image_url: url }}
          className="aspect-[12/5] w-full rounded-md sm:w-72"
        />
        <div className="flex flex-col gap-2">
          {url ? null : <p className="text-sm text-muted-foreground">{text.noImage}</p>}
          <input
            ref={input}
            id={`hero-image-${slide.id}`}
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            onChange={onChange}
          />
          <Button
            type="button"
            size="sm"
            className="self-start"
            onClick={() => input.current?.click()}
            disabled={upload.pending}
          >
            <ImageUp aria-hidden="true" className="size-4" />
            {upload.pending ? text.imageUploading : url ? text.imageReplace : text.imageChoose}
          </Button>
          <p className="max-w-sm text-xs text-muted-foreground">{text.imageHint}</p>
        </div>
      </div>
      <div className="max-w-xs">
        <BatchProgress percent={percent} label={text.image} />
      </div>
      <UploadIssues issues={issue ? [issue] : []} />
    </fieldset>
  );
}

function SlideForm({
  slide,
  nextOrder,
  onCreated,
  onDone,
}: {
  slide: HeroSlideItem | null;
  nextOrder: number;
  onCreated: (id: string) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [values, setValues] = useState<Values>(() => valuesOf(slide, nextOrder));
  const submit = useAction(
    async () =>
      slide
        ? unwrap(api.admin["hero-slides"][":id"].$patch({ param: { id: slide.id }, json: bodyOf(values) }))
        : unwrap(api.admin["hero-slides"].$post({ json: bodyOf(values) })),
    { successToast: slide ? text.saved : text.createdUploadNext },
  );
  const destroy = useAction(
    async () =>
      slide ? expectOk(api.admin["hero-slides"][":id"].$delete({ param: { id: slide.id } })) : true,
    { successToast: text.deleted },
  );
  const prefix = `hero-${slide?.id ?? "new"}`;

  function set<K extends keyof Values>(name: K, value: Values[K]) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function refresh() {
    await refreshHeroSlidesCache();
    router.refresh();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await submit.run();
    if (!result) return;
    await refresh();
    if (slide) onDone();
    else onCreated(result.data.id);
  }

  async function onDelete() {
    if (!slide) return;
    const confirmed = await confirm({
      title: text.deleteTitle,
      description: text.deleteBody,
      confirmLabel: adminCopy.common.delete,
      tone: "danger",
      details: [{ label: text.heading, value: slide.heading }],
    });
    if (!confirmed) return;
    if (await destroy.run()) {
      await refresh();
      onDone();
    }
  }

  const errors = submit.fieldErrors;
  const error = submit.error ?? destroy.error;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <FormField
        id={`${prefix}-heading`}
        label={text.heading}
        value={values.heading}
        maxLength={80}
        onChange={(event) => set("heading", event.target.value)}
        error={errors.heading}
      />
      <TextareaField
        id={`${prefix}-body`}
        label={text.body}
        rows={2}
        maxLength={200}
        value={values.body}
        onChange={(event) => set("body", event.target.value)}
        error={errors.body}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          id={`${prefix}-button-label`}
          label={text.buttonLabel}
          value={values.buttonLabel}
          maxLength={30}
          onChange={(event) => set("buttonLabel", event.target.value)}
          error={errors.button_label}
          hint={text.buttonPairHint}
        />
        <FormField
          id={`${prefix}-button-href`}
          label={text.buttonHref}
          value={values.buttonHref}
          maxLength={300}
          placeholder="/search?q=batik"
          onChange={(event) => set("buttonHref", event.target.value)}
          error={errors.button_href}
          hint={text.buttonHrefHint}
        />
        <FormField
          id={`${prefix}-sort-order`}
          label={adminCopy.common.sortOrder}
          type="number"
          inputMode="numeric"
          min={0}
          value={values.sortOrder}
          onChange={(event) => set("sortOrder", event.target.value)}
          error={errors.sort_order}
        />
        <div className="flex items-end pb-2">
          <Checkbox
            id={`${prefix}-active`}
            label={text.active}
            checked={values.isActive}
            onChange={(event) => set("isActive", event.target.checked)}
          />
        </div>
      </div>
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={submit.pending}>
          {adminCopy.common.save}
        </Button>
        {slide ? (
          <Button
            type="button"
            size="sm"
            variant="destructive-outline"
            disabled={destroy.pending}
            onClick={onDelete}
          >
            {adminCopy.common.delete}
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {adminCopy.common.cancel}
        </Button>
      </div>
    </form>
  );
}

export function HeroSlidesManager({ slides }: { slides: ReadonlyArray<HeroSlideItem> }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const nextOrder = slides.reduce((highest, slide) => Math.max(highest, slide.sort_order + 1), 0);

  async function imageSaved() {
    await refreshHeroSlidesCache();
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{text.intro}</p>
      {editing === "new" ? (
        <SlideForm
          slide={null}
          nextOrder={nextOrder}
          onCreated={(id) => setEditing(id)}
          onDone={() => setEditing(null)}
        />
      ) : (
        <Button className="w-full sm:w-auto sm:self-start" onClick={() => setEditing("new")}>
          {text.create}
        </Button>
      )}
      {slides.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {text.empty}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {slides.map((slide) => (
            <li key={slide.id} data-hero-slide-item={slide.id} className="flex flex-col gap-3 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <SlideThumb slide={slide} className="aspect-[12/5] w-24 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium [overflow-wrap:anywhere]">{slide.heading}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <StatusBadge tone={slide.is_active ? "success" : "neutral"}>
                        {slide.is_active ? text.statusActive : text.statusInactive}
                      </StatusBadge>
                      {slide.image_url ? null : <StatusBadge tone="warning">{text.noImage}</StatusBadge>}
                      <span>{text.order(slide.sort_order)}</span>
                      {slide.button_href ? <span className="break-all">· {slide.button_href}</span> : null}
                    </div>
                  </div>
                </div>
                {editing === slide.id ? null : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => setEditing(slide.id)}
                  >
                    {adminCopy.common.edit}
                  </Button>
                )}
              </div>
              {editing === slide.id ? (
                <>
                  <SlideForm
                    slide={slide}
                    nextOrder={nextOrder}
                    onCreated={() => undefined}
                    onDone={() => setEditing(null)}
                  />
                  <SlideImageField slide={slide} onSaved={imageSaved} />
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

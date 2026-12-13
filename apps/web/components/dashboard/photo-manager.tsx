"use client";

import { ArrowLeft, ArrowRight, ImageUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import type { ProductDetail } from "@/lib/api/catalog";
import { api } from "@/lib/api/client";
import { isApiError, unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { type SelectedImage, useImageSelection } from "@/lib/hooks/use-image-selection";
import { useUploadQueue } from "@/lib/hooks/use-upload-queue";
import { IMAGE_ACCEPT as ACCEPT, progressFetch } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { UploadIssues, UploadQueueList } from "../upload/upload-ui";

const photoToolClass =
  "flex size-9 cursor-pointer items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm hover:bg-background disabled:cursor-not-allowed disabled:opacity-50 sm:size-8";

function photoMoveClass(side: string): string {
  return cn(
    "absolute bottom-2 flex size-10 cursor-pointer items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm hover:bg-background disabled:cursor-not-allowed disabled:opacity-50 sm:size-8",
    side,
  );
}

type Image = ProductDetail["images"][number];

export function PhotoManager({
  productId,
  initialImages,
  maxImages,
  disabled,
}: {
  productId: string;
  initialImages: Image[];
  maxImages: number;
  disabled?: boolean;
}) {
  const router = useRouter();
  const addInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
  const [images, setImages] = useState<Image[]>(initialImages);
  const selection = useImageSelection(maxImages);
  const queue = useUploadQueue();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function run(action: () => Promise<{ data: ProductDetail }>): Promise<boolean> {
    try {
      const body = await action();
      setImages(body.data.images);
      return true;
    } catch (error) {
      setErrors((current) => [...current, isApiError(error) ? error.message : copy.common.unexpectedError]);
      return false;
    }
  }

  async function upload(
    sources: SelectedImage[],
    send: (file: File, fetcher: typeof fetch) => Promise<unknown>,
  ) {
    const result = await queue.run(sources, async (file, onProgress) => {
      const body = (await send(file, progressFetch(onProgress))) as { data: ProductDetail };
      setImages(body.data.images);
    });
    if (result.failed.length === 0) {
      queue.reset();
      selection.clear();
    }
  }

  function startUpload() {
    queue.reset();
    selection.clear();
    setErrors([]);
    setBusy(true);
  }

  async function onAdd(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    startUpload();
    const prepared = await selection.add(files, maxImages - images.length);
    await upload(prepared, (file, fetcher) =>
      unwrap(
        api.products[":id"].images.$post({ param: { id: productId }, form: { file } }, { fetch: fetcher }),
      ),
    );
    setBusy(false);
    router.refresh();
  }

  async function onReplace(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const imageId = replaceTarget.current;
    event.target.value = "";
    if (!file || !imageId) return;
    startUpload();
    const prepared = await selection.add([file], 1);
    await upload(prepared, (next, fetcher) =>
      unwrap(
        api.products[":id"].images[":imageId"].$put(
          { param: { id: productId, imageId }, form: { file: next } },
          { fetch: fetcher },
        ),
      ),
    );
    setBusy(false);
    router.refresh();
  }

  async function move(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= images.length) return;
    const ids = images.map((image) => image.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(target, 0, moved);
    setErrors([]);
    setBusy(true);
    await run(() =>
      unwrap(api.products[":id"].images.order.$patch({ param: { id: productId }, json: { image_ids: ids } })),
    );
    setBusy(false);
    router.refresh();
  }

  async function remove(imageId: string) {
    const confirmed = await confirm({
      title: copy.dialogs.removePhoto.title,
      description: copy.dialogs.removePhoto.body,
      confirmLabel: copy.dialogs.removePhoto.action,
      tone: "danger",
    });
    if (!confirmed) return;
    setErrors([]);
    setBusy(true);
    await run(() =>
      unwrap(api.products[":id"].images[":imageId"].$delete({ param: { id: productId, imageId } })),
    );
    setBusy(false);
    router.refresh();
  }

  const locked = disabled || busy;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{copy.listingForm.photosHint}</p>
      {[...new Set(errors)].map((message) => (
        <Alert key={message} variant="error">
          {message}
        </Alert>
      ))}
      <UploadIssues issues={selection.issues} />
      {selection.preparing ? (
        <p role="status" className="text-sm text-muted-foreground">
          {copy.upload.preparing}
        </p>
      ) : null}
      <UploadQueueList items={queue.items} />
      {images.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.listingForm.noPhotos}</p>
      ) : null}
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((image, index) => (
          <li key={image.id} className="flex flex-col gap-2">
            <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-muted">
              <img
                src={image.thumb}
                alt={`${copy.product.photoOf(index + 1, images.length)}`}
                width={image.width}
                height={image.height}
                className="size-full object-cover"
              />
              {index === 0 ? (
                <span className="absolute left-2 top-2 rounded bg-foreground/80 px-1.5 py-0.5 text-xs text-background">
                  {copy.listingForm.cover}
                </span>
              ) : null}
              {index > 0 ? (
                <button
                  type="button"
                  aria-label={copy.listingForm.moveLeft}
                  disabled={locked}
                  onClick={() => move(index, -1)}
                  className={photoMoveClass("left-2")}
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                </button>
              ) : null}
              {index < images.length - 1 ? (
                <button
                  type="button"
                  aria-label={copy.listingForm.moveRight}
                  disabled={locked}
                  onClick={() => move(index, 1)}
                  className={photoMoveClass("right-2")}
                >
                  <ArrowRight aria-hidden="true" className="size-4" />
                </button>
              ) : null}
              <div className="absolute right-2 top-2 flex gap-1.5">
                <button
                  type="button"
                  aria-label={copy.listingForm.replacePhotoOf(index + 1)}
                  disabled={locked}
                  onClick={() => {
                    replaceTarget.current = image.id;
                    replaceInput.current?.click();
                  }}
                  className={photoToolClass}
                >
                  <ImageUp aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={copy.listingForm.removePhotoOf(index + 1)}
                  disabled={locked}
                  onClick={() => remove(image.id)}
                  className={cn(photoToolClass, "text-destructive")}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <input
        ref={addInput}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onAdd}
      />
      <input
        ref={replaceInput}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onReplace}
      />
      <div>
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          disabled={locked || images.length >= maxImages}
          onClick={() => addInput.current?.click()}
        >
          {copy.listingForm.addPhotos}
        </Button>
      </div>
    </div>
  );
}

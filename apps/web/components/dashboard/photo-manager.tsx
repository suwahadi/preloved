"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ProductDetail } from "@/lib/api/catalog";
import { api } from "@/lib/api/client";
import { isApiError, unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { type SelectedImage, useImageSelection } from "@/lib/hooks/use-image-selection";
import { useUploadQueue } from "@/lib/hooks/use-upload-queue";
import { IMAGE_ACCEPT as ACCEPT, progressFetch } from "@/lib/upload";
import { UploadIssues, UploadQueueList } from "../upload/upload-ui";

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
          <li key={image.id} className="flex flex-col gap-2 rounded-lg border border-border p-2">
            <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-muted">
              <img
                src={image.thumb}
                alt={`${copy.product.photoOf(index + 1, images.length)}`}
                width={image.width}
                height={image.height}
                className="size-full object-cover"
              />
              {index === 0 ? (
                <span className="absolute left-1 top-1 rounded bg-foreground/80 px-1.5 py-0.5 text-[10px] text-background">
                  {copy.listingForm.cover}
                </span>
              ) : null}
            </div>
            <div className="flex items-center justify-between">
              <Button
                size="sm"
                variant="ghost"
                aria-label={copy.listingForm.moveLeft}
                disabled={locked || index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={copy.listingForm.moveRight}
                disabled={locked || index === images.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <Button
                size="sm"
                variant="outline"
                className="px-2"
                disabled={locked}
                onClick={() => {
                  replaceTarget.current = image.id;
                  replaceInput.current?.click();
                }}
              >
                {copy.listingForm.replacePhoto}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="px-2 text-destructive"
                disabled={locked}
                onClick={() => remove(image.id)}
              >
                {copy.listingForm.removePhoto}
              </Button>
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
          disabled={locked || images.length >= maxImages}
          onClick={() => addInput.current?.click()}
        >
          {copy.listingForm.addPhotos}
        </Button>
      </div>
    </div>
  );
}

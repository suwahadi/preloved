"use client";

import { ImagePlus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import type { useImageSelection } from "@/lib/hooks/use-image-selection";
import type { QueueItem } from "@/lib/hooks/use-upload-queue";
import { IMAGE_ACCEPT } from "@/lib/upload";
import { SelectedImages, UploadIssues, UploadQueueList } from "../upload/upload-ui";

export function NewListingPhotos({
  selection,
  maxImages,
  queueItems,
  disabled,
}: {
  selection: ReturnType<typeof useImageSelection>;
  maxImages: number;
  queueItems: QueueItem[];
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const full = selection.items.length >= maxImages;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{copy.listingForm.newPhotosHint(maxImages)}</p>
      <UploadIssues issues={selection.issues} />
      {queueItems.length > 0 ? (
        <UploadQueueList items={queueItems} />
      ) : (
        <SelectedImages items={selection.items} onRemove={selection.remove} disabled={disabled} />
      )}
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          await selection.add(files);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || full || selection.preparing}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden="true" className="size-4" />
          {selection.items.length > 0 ? copy.upload.addMore : copy.upload.choose}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {selection.preparing
            ? copy.upload.preparing
            : copy.upload.selected(selection.items.length, maxImages)}
        </span>
      </div>
    </div>
  );
}

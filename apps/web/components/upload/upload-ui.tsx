"use client";

import { CheckCircle2, CircleAlert, ImagePlus, LoaderCircle, X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import type { SelectedImage, useImageSelection } from "@/lib/hooks/use-image-selection";
import type { QueueItem, QueueStatus } from "@/lib/hooks/use-upload-queue";
import { IMAGE_ACCEPT } from "@/lib/upload";
import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export function statusText(status: QueueStatus, percent: number): string {
  if (status === "waiting") return copy.upload.waiting;
  if (status === "uploading") return copy.upload.uploadingPercent(percent);
  if (status === "processing") return copy.upload.processing;
  if (status === "done") return copy.upload.done;
  return "";
}

export function UploadIssues({ issues }: { issues: string[] }) {
  if (issues.length === 0) return null;
  return (
    <ul
      role="alert"
      className="flex flex-col gap-1 rounded-md border border-destructive/30 bg-danger-soft p-3"
    >
      {issues.map((issue) => (
        <li key={issue} className="flex items-start gap-2 text-sm text-danger-soft-foreground">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{issue}</span>
        </li>
      ))}
    </ul>
  );
}

export function SelectedImages({
  items,
  onRemove,
  disabled,
  className,
}: {
  items: SelectedImage[];
  onRemove: (id: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {items.map((item) => (
        <li
          key={item.id}
          className="relative size-20 overflow-hidden rounded-md border border-border bg-muted"
        >
          <img src={item.url} alt={item.name} className="size-full object-cover" />
          <button
            type="button"
            disabled={disabled}
            aria-label={copy.upload.remove(item.name)}
            onClick={() => onRemove(item.id)}
            className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-foreground/75 text-background hover:bg-foreground disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ImageAttachField({
  id,
  label,
  hint,
  selection,
  max,
  disabled,
  error,
}: {
  id: string;
  label: string;
  hint: string;
  selection: ReturnType<typeof useImageSelection>;
  max: number;
  disabled?: boolean;
  error?: string | undefined;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-sm font-medium">
        {label}
      </span>
      <input
        ref={input}
        id={id}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        onChange={async (event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          await selection.add(files);
        }}
      />
      <SelectedImages items={selection.items} onRemove={selection.remove} disabled={disabled} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-describedby={hintId}
          disabled={disabled || selection.preparing || selection.items.length >= max}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden="true" className="size-4" />
          {selection.items.length > 0 ? copy.upload.addMore : copy.upload.choose}
        </Button>
        <span role="status" className="text-xs text-muted-foreground">
          {selection.preparing ? copy.upload.preparing : copy.upload.selected(selection.items.length, max)}
        </span>
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {hint}
      </p>
      <UploadIssues issues={selection.issues} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export function BatchProgress({ percent, label }: { percent: number | null; label: string }) {
  if (percent === null) return null;
  const text = percent >= 100 ? copy.upload.processing : copy.upload.uploadingPercent(percent);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 text-sm">
        <LoaderCircle
          aria-hidden="true"
          className="size-4 animate-spin text-primary motion-reduce:animate-none"
        />
        <span aria-live="polite">{text}</span>
      </div>
      <ProgressBar value={percent} label={label} />
    </div>
  );
}

export function UploadQueueList({ items }: { items: QueueItem[] }) {
  if (items.length === 0) return null;
  const done = items.filter((item) => item.status === "done").length;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <p aria-live="polite" className="text-sm font-medium">
        {copy.upload.overall(done, items.length)}
      </p>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3">
            <img src={item.url} alt="" className="size-10 shrink-0 rounded object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium">{item.name}</span>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1",
                    item.status === "error" ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {item.status === "done" ? (
                    <CheckCircle2 aria-hidden="true" className="size-3.5 text-primary" />
                  ) : null}
                  {item.status === "error" ? <CircleAlert aria-hidden="true" className="size-3.5" /> : null}
                  {statusText(item.status, item.percent)}
                </span>
              </div>
              {item.status === "error" ? (
                <p className="text-xs text-destructive">{item.error}</p>
              ) : (
                <ProgressBar value={item.percent} label={copy.upload.progressLabel(item.name)} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

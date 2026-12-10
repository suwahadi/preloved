"use client";

import { ImageIcon, ImageUp, Trash } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { BatchProgress, UploadIssues } from "@/components/upload/upload-ui";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { refreshCategoryCache } from "@/lib/cache-actions";
import { copy } from "@/lib/copy";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { IMAGE_ACCEPT, ImageFileError, prepareImage, progressFetch } from "@/lib/upload";

export function CategoryThumb({
  url,
  name,
  className,
}: {
  url: string | null;
  name: string;
  className: string;
}) {
  if (!url) {
    return (
      <span
        aria-hidden="true"
        className={`${className} flex items-center justify-center bg-muted text-muted-foreground`}
      >
        <ImageIcon className="size-1/3 max-h-6 max-w-6" strokeWidth={1.5} />
      </span>
    );
  }
  return <img src={url} alt={adminCopy.master.thumbnailOf(name)} className={`${className} object-cover`} />;
}

export function CategoryImageField({
  categoryId,
  name,
  initialUrl,
}: {
  categoryId: string;
  name: string;
  initialUrl: string | null;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const text = adminCopy.master;
  const [url, setUrl] = useState(initialUrl);
  const [percent, setPercent] = useState<number | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const upload = useAction(
    async (file: File) =>
      unwrap(
        api.admin.categories[":id"].image.$put(
          { param: { id: categoryId }, form: { file } },
          { fetch: progressFetch(setPercent) },
        ),
      ),
    { successToast: text.thumbnailSaved, errorToast: true },
  );
  const remove = useAction(
    async () => unwrap(api.admin.categories[":id"].image.$delete({ param: { id: categoryId } })),
    { successToast: text.thumbnailRemoved, errorToast: true },
  );
  const busy = upload.pending || remove.pending;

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
    if (result) await applied(result.data.image_url);
  }

  async function applied(next: string | null) {
    await refreshCategoryCache();
    setUrl(next);
    router.refresh();
  }

  async function onRemove() {
    const confirmed = await confirm({
      title: text.thumbnailRemoveTitle,
      description: text.thumbnailRemoveBody,
      confirmLabel: text.thumbnailRemove,
      tone: "danger",
      details: [{ label: adminCopy.common.name, value: name }],
    });
    if (!confirmed) return;
    const result = await remove.run();
    if (result) await applied(result.data.image_url);
  }

  const inputId = `category-image-${categoryId}`;
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
      <legend className="px-1 text-sm font-medium">{text.thumbnail}</legend>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <CategoryThumb url={url} name={name} className="aspect-[4/3] w-full rounded-md sm:w-48" />
        <div className="flex flex-col gap-2">
          {url ? null : <p className="text-sm text-muted-foreground">{text.thumbnailNone}</p>}
          <input
            ref={input}
            id={inputId}
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            onChange={onChange}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => input.current?.click()} disabled={busy}>
              <ImageUp aria-hidden="true" className="size-4" />
              {upload.pending ? text.thumbnailUploading : url ? text.thumbnailReplace : text.thumbnailChoose}
            </Button>
            {url ? (
              <Button type="button" size="sm" variant="outline" onClick={onRemove} disabled={busy}>
                <Trash aria-hidden="true" className="size-4" />
                {text.thumbnailRemove}
              </Button>
            ) : null}
          </div>
          <p className="max-w-sm text-xs text-muted-foreground">{text.thumbnailHint}</p>
        </div>
      </div>
      <div className="max-w-xs">
        <BatchProgress percent={percent} label={text.thumbnail} />
      </div>
      <UploadIssues issues={issue ? [issue] : []} />
    </fieldset>
  );
}

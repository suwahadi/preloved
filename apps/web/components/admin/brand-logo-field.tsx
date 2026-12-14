"use client";

import { ImageUp, Trash } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";
import { BrandLogo } from "@/components/catalog/brand-logo";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { BatchProgress, UploadIssues } from "@/components/upload/upload-ui";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { refreshBrandCache } from "@/lib/cache-actions";
import { copy } from "@/lib/copy";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { IMAGE_ACCEPT, ImageFileError, prepareImage, progressFetch } from "@/lib/upload";

export function BrandLogoField({
  brandId,
  name,
  initialUrl,
}: {
  brandId: string;
  name: string;
  initialUrl: string | null;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const text = adminCopy.brands;
  const [url, setUrl] = useState(initialUrl);
  const [percent, setPercent] = useState<number | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const upload = useAction(
    async (file: File) =>
      unwrap(
        api.admin.brands[":id"].logo.$put(
          { param: { id: brandId }, form: { file } },
          { fetch: progressFetch(setPercent) },
        ),
      ),
    { successToast: text.logoSaved, errorToast: true },
  );
  const remove = useAction(
    async () => unwrap(api.admin.brands[":id"].logo.$delete({ param: { id: brandId } })),
    { successToast: text.logoRemoved, errorToast: true },
  );
  const busy = upload.pending || remove.pending;

  async function applied(next: string | null) {
    await refreshBrandCache();
    setUrl(next);
    router.refresh();
  }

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
    if (result) await applied(result.data.logo_url);
  }

  async function onRemove() {
    const confirmed = await confirm({
      title: text.logoRemoveTitle,
      description: text.logoRemoveBody,
      confirmLabel: text.logoRemove,
      tone: "danger",
      details: [{ label: adminCopy.common.name, value: name }],
    });
    if (!confirmed) return;
    const result = await remove.run();
    if (result) await applied(result.data.logo_url);
  }

  return (
    <fieldset aria-label={text.logoOf(name)} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <BrandLogo name={name} logoUrl={url} className="size-9 border border-border text-xs ring-0" />
        <input
          ref={input}
          type="file"
          accept={IMAGE_ACCEPT}
          aria-label={text.logoOf(name)}
          className="sr-only"
          onChange={onChange}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => input.current?.click()}
          disabled={busy}
        >
          <ImageUp aria-hidden="true" className="size-4" />
          {upload.pending ? text.logoUploading : url ? text.logoReplace : text.logoChoose}
        </Button>
        {url ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onRemove}
            disabled={busy}
            aria-label={text.logoRemove}
            title={text.logoRemove}
          >
            <Trash aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
      </div>
      <BatchProgress percent={percent} label={text.logo} />
      <UploadIssues issues={issue ? [issue] : []} />
    </fieldset>
  );
}

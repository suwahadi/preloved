"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";
import { Avatar } from "@/components/catalog/avatar";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { IMAGE_ACCEPT, ImageFileError, prepareImage, progressFetch } from "@/lib/upload";
import { BatchProgress, UploadIssues } from "../upload/upload-ui";

export function AvatarUploader({ name, initialUrl }: { name: string; initialUrl: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [percent, setPercent] = useState<number | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const upload = useAction(
    async (file: File) =>
      unwrap(api.users.me.avatar.$put({ form: { file } }, { fetch: progressFetch(setPercent) })),
    { successToast: copy.profile.avatarSaved, errorToast: true },
  );
  const remove = useAction(async () => unwrap(api.users.me.avatar.$delete()), {
    successToast: copy.profile.avatarRemoved,
    errorToast: true,
  });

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
      setUrl(result.data.avatar_url);
      router.refresh();
    }
  }

  async function onRemove() {
    const result = await remove.run();
    if (result) {
      setUrl(result.data.avatar_url);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <Avatar name={name} url={url} size={80} />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id="avatar-file"
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            onChange={onChange}
          />
          <Button size="sm" onClick={() => input.current?.click()} disabled={upload.pending}>
            {upload.pending ? copy.profile.avatarUploading : copy.profile.avatarUpload}
          </Button>
          {url ? (
            <Button
              size="sm"
              variant="outline"
              onClick={onRemove}
              disabled={remove.pending || upload.pending}
            >
              {copy.profile.avatarRemove}
            </Button>
          ) : null}
        </div>
      </div>
      <div className="max-w-xs">
        <BatchProgress percent={percent} label={copy.profile.avatarUpload} />
      </div>
      <UploadIssues issues={issue ? [issue] : []} />
      <p className="text-xs text-muted-foreground">{copy.profile.avatarHint}</p>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useRef, useState } from "react";
import { Avatar } from "@/components/catalog/avatar";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function AvatarUploader({ name, initialUrl }: { name: string; initialUrl: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [done, setDone] = useState(false);
  const upload = useAction(async (file: File) => unwrap(api.users.me.avatar.$put({ form: { file } })));
  const remove = useAction(async () => unwrap(api.users.me.avatar.$delete()));

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setDone(false);
    const result = await upload.run(file);
    if (result) {
      setUrl(result.data.avatar_url);
      setDone(true);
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

  const error = upload.error ?? remove.error;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <Avatar name={name} url={url} size={80} />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id="avatar-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={onChange}
          />
          <Button size="sm" onClick={() => input.current?.click()} disabled={upload.pending}>
            {upload.pending ? copy.profile.avatarUploading : copy.profile.avatarUpload}
          </Button>
          {url ? (
            <Button size="sm" variant="outline" onClick={onRemove} disabled={remove.pending}>
              {copy.profile.avatarRemove}
            </Button>
          ) : null}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{copy.profile.avatarHint}</p>
      {done ? <Alert variant="success">{copy.profile.avatarSaved}</Alert> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}
    </div>
  );
}

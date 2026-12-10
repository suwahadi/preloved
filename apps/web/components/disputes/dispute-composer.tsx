"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { useImageSelection } from "@/lib/hooks/use-image-selection";
import { progressFetch } from "@/lib/upload";
import { BatchProgress, ImageAttachField } from "../upload/upload-ui";
import { DISPUTE_MAX_IMAGES } from "./open-dispute-form";

export function DisputeComposer({ disputeId, admin = false }: { disputeId: string; admin?: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const photos = useImageSelection(DISPUTE_MAX_IMAGES);
  const [percent, setPercent] = useState<number | null>(null);
  const files = photos.items.map((item) => item.file);
  const post = useAction(async () => {
    const form = {
      ...(body.trim() ? { body: body.trim() } : {}),
      ...(files.length > 0 ? { file: files } : {}),
    };
    const param = { id: disputeId };
    const options = files.length > 0 ? { fetch: progressFetch(setPercent) } : {};
    return admin
      ? unwrap(api.admin.disputes[":id"].messages.$post({ param, form }, options))
      : unwrap(api.disputes[":id"].messages.$post({ param, form }, options));
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (files.length > 0) setPercent(0);
    const result = await post.run();
    setPercent(null);
    if (result) {
      setBody("");
      photos.clear();
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-3" noValidate>
      <TextareaField
        id="dispute-message"
        label={copy.disputes.message}
        rows={3}
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        error={post.fieldErrors.body}
      />
      <ImageAttachField
        id="dispute-message-photos"
        label={copy.disputes.attach}
        hint={copy.disputes.photosHint(DISPUTE_MAX_IMAGES)}
        selection={photos}
        max={DISPUTE_MAX_IMAGES}
        disabled={post.pending}
      />
      <BatchProgress percent={percent} label={copy.disputes.attach} />
      {post.error && !post.fieldErrors.body ? <Alert variant="error">{post.error}</Alert> : null}
      <Button
        type="submit"
        className="self-start"
        disabled={post.pending || photos.preparing || (body.trim().length === 0 && files.length === 0)}
      >
        {copy.disputes.send}
      </Button>
    </form>
  );
}

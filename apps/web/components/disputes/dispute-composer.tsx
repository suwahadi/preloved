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
import { DISPUTE_MAX_IMAGES } from "./open-dispute-form";

export function DisputeComposer({ disputeId, admin = false }: { disputeId: string; admin?: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [inputKey, setInputKey] = useState(0);
  const post = useAction(async () => {
    const form = {
      ...(body.trim() ? { body: body.trim() } : {}),
      ...(files.length > 0 ? { file: files } : {}),
    };
    const param = { id: disputeId };
    return admin
      ? unwrap(api.admin.disputes[":id"].messages.$post({ param, form }))
      : unwrap(api.disputes[":id"].messages.$post({ param, form }));
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await post.run()) {
      setBody("");
      setFiles([]);
      setInputKey((value) => value + 1);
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
      <input
        key={inputKey}
        type="file"
        aria-label={copy.disputes.attach}
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, DISPUTE_MAX_IMAGES))}
        className="text-sm"
      />
      {post.error && !post.fieldErrors.body ? <Alert variant="error">{post.error}</Alert> : null}
      <Button
        type="submit"
        className="self-start"
        disabled={post.pending || (body.trim().length === 0 && files.length === 0)}
      >
        {copy.disputes.send}
      </Button>
    </form>
  );
}

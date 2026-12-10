"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { useImageSelection } from "@/lib/hooks/use-image-selection";
import { IMAGE_ACCEPT, progressFetch } from "@/lib/upload";
import { BatchProgress, SelectedImages, UploadIssues } from "../upload/upload-ui";

export function WithdrawalCompleteForm({ id }: { id: string }) {
  const router = useRouter();
  const proof = useImageSelection(1);
  const [percent, setPercent] = useState<number | null>(null);
  const confirm = useConfirm();
  const text = adminCopy.confirmations.withdrawalComplete;
  const selected = proof.items[0] ?? null;
  const complete = useAction(
    async (file: File) =>
      unwrap(
        api.admin.withdrawals[":id"].complete.$post(
          { param: { id }, form: { file } },
          { fetch: progressFetch(setPercent) },
        ),
      ),
    { successToast: text.done },
  );

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    proof.clear();
    await proof.add([file], 1);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const confirmed = await confirm({
      title: text.title,
      description: text.body,
      confirmLabel: adminCopy.withdrawals.complete,
      tone: "primary",
      typeToConfirm: text.word,
      details: [{ label: adminCopy.withdrawals.proof, value: selected.name }],
    });
    if (!confirmed) return;
    setPercent(0);
    const result = await complete.run(selected.file);
    setPercent(null);
    if (result) router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 rounded-md border border-border p-3" noValidate>
      <Label htmlFor="withdrawal-proof">{adminCopy.withdrawals.proof}</Label>
      <input
        id="withdrawal-proof"
        type="file"
        accept={IMAGE_ACCEPT}
        disabled={complete.pending}
        onChange={onChange}
        className="text-sm"
      />
      <SelectedImages items={proof.items} onRemove={proof.remove} disabled={complete.pending} />
      <p className="text-xs text-muted-foreground">{adminCopy.withdrawals.proofHint}</p>
      <UploadIssues issues={proof.issues} />
      <BatchProgress percent={percent} label={adminCopy.withdrawals.proof} />
      {complete.error ? <Alert variant="error">{complete.error}</Alert> : null}
      <Button
        type="submit"
        size="sm"
        className="self-start"
        disabled={!selected || proof.preparing || complete.pending}
      >
        {adminCopy.withdrawals.complete}
      </Button>
    </form>
  );
}

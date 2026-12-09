"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

export function WithdrawalCompleteForm({ id }: { id: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const complete = useAction(async (proof: File) =>
    unwrap(api.admin.withdrawals[":id"].complete.$post({ param: { id }, form: { file: proof } })),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !window.confirm(adminCopy.common.confirm)) return;
    if (await complete.run(file)) router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 rounded-md border border-border p-3" noValidate>
      <Label htmlFor="withdrawal-proof">{adminCopy.withdrawals.complete}</Label>
      <input
        id="withdrawal-proof"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        className="text-sm"
      />
      <p className="text-xs text-muted-foreground">{adminCopy.withdrawals.proofHint}</p>
      {complete.error ? <Alert variant="error">{complete.error}</Alert> : null}
      <Button type="submit" size="sm" className="self-start" disabled={!file || complete.pending}>
        {adminCopy.withdrawals.complete}
      </Button>
    </form>
  );
}

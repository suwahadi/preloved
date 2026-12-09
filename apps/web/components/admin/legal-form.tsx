"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

const types = ["terms", "privacy", "prohibited_items"] as const;
type LegalType = (typeof types)[number];

export function LegalForm({ current }: { current: Record<LegalType, string> }) {
  const router = useRouter();
  const copy = adminCopy.legal;
  const [type, setType] = useState<LegalType>("terms");
  const [content, setContent] = useState(current.terms);
  const [reason, setReason] = useState("");
  const [saved, setSaved] = useState(false);
  const publish = useAction(async () =>
    unwrap(
      api.admin["legal-documents"].$post({
        json: { type, content_md: content.trim(), ...(reason.trim() ? { reason: reason.trim() } : {}) },
      }),
    ),
  );

  function changeType(next: LegalType) {
    setType(next);
    setContent(current[next]);
    setSaved(false);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(copy.confirm)) return;
    setSaved(false);
    if (await publish.run()) {
      setReason("");
      setSaved(true);
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <h2 className="font-semibold">{copy.publish}</h2>
      <SelectField
        id="legal-type"
        label={copy.type}
        value={type}
        onChange={(event) => changeType(event.target.value as LegalType)}
        options={types.map((value) => ({ value, label: adminCopy.labels.legalType[value] }))}
      />
      <TextareaField
        id="legal-content"
        label={copy.content}
        rows={16}
        className="font-mono text-sm"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        error={publish.fieldErrors.content_md}
      />
      <FormField
        id="legal-reason"
        label={adminCopy.common.reasonOptional}
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {publish.error && !publish.fieldErrors.content_md ? (
        <Alert variant="error">{publish.error}</Alert>
      ) : null}
      {saved ? <Alert variant="success">{adminCopy.common.saved}</Alert> : null}
      <Button type="submit" className="self-start" disabled={publish.pending || content.trim().length < 20}>
        {copy.publish}
      </Button>
    </form>
  );
}

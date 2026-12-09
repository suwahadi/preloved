"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

export function KeywordForm() {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const add = useAction(async () =>
    unwrap(api.admin["blocked-keywords"].$post({ json: { keyword: keyword.trim() } })),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await add.run()) {
      setKeyword("");
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl items-end gap-2" noValidate>
      <div className="flex-1">
        <FormField
          id="blocked-keyword"
          label={adminCopy.keywords.keyword}
          value={keyword}
          maxLength={100}
          onChange={(event) => setKeyword(event.target.value)}
          error={add.fieldErrors.keyword ?? add.error ?? undefined}
          hint={adminCopy.keywords.hint}
        />
      </div>
      <Button type="submit" disabled={add.pending || keyword.trim().length < 2}>
        {adminCopy.keywords.add}
      </Button>
    </form>
  );
}

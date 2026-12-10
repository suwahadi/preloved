"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const error = add.fieldErrors.keyword ?? add.error ?? undefined;
  const messageId = error ? "blocked-keyword-error" : "blocked-keyword-hint";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await add.run()) {
      setKeyword("");
      router.refresh();
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex max-w-2xl flex-col gap-1.5 rounded-lg border border-border p-4"
      noValidate
    >
      <Label htmlFor="blocked-keyword">{adminCopy.keywords.keyword}</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="blocked-keyword"
          value={keyword}
          maxLength={100}
          onChange={(event) => setKeyword(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={messageId}
          className="sm:flex-1"
        />
        <Button type="submit" className="shrink-0" disabled={add.pending || keyword.trim().length < 2}>
          <Plus aria-hidden="true" className="size-4" />
          {adminCopy.keywords.add}
        </Button>
      </div>
      {error ? (
        <p id="blocked-keyword-error" className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        <p id="blocked-keyword-hint" className="text-xs text-muted-foreground">
          {adminCopy.keywords.hint}
        </p>
      )}
    </form>
  );
}

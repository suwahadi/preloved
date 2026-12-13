"use client";

import { ExternalLink, Eye, PencilLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { type LegalType, legalPublicPaths, legalTypes } from "@/lib/legal";
import { Markdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";

const MIN_CONTENT = 20;
const modes = ["write", "preview"] as const;
type Mode = (typeof modes)[number];

export function PublicLegalLink({
  type,
  withLabel = false,
  className,
}: {
  type: LegalType;
  withLabel?: boolean;
  className?: string;
}) {
  const label = adminCopy.labels.legalType[type];
  return (
    <a
      href={legalPublicPaths[type]}
      target="_blank"
      rel="noopener noreferrer"
      title={adminCopy.legal.viewPublicOf(label)}
      aria-label={withLabel ? undefined : adminCopy.legal.viewPublicOf(label)}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md text-sm text-primary hover:bg-primary/10",
        withLabel ? "-ml-3 h-10 self-start px-3 sm:ml-0 sm:self-auto" : "size-10 sm:size-8",
        className,
      )}
    >
      <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
      {withLabel ? <span>{adminCopy.legal.viewPublic}</span> : null}
    </a>
  );
}

export function LegalForm({
  current,
  published,
}: {
  current: Record<LegalType, string>;
  published: Record<LegalType, boolean>;
}) {
  const router = useRouter();
  const copy = adminCopy.legal;
  const [type, setType] = useState<LegalType>("terms");
  const [content, setContent] = useState(current.terms);
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<Mode>("write");
  const tabRefs = useRef<Record<Mode, HTMLButtonElement | null>>({ write: null, preview: null });
  const baseId = useId();
  const confirm = useConfirm();
  const text = adminCopy.confirmations.legal;
  const trimmed = content.trim();
  const publish = useAction(
    async () =>
      unwrap(
        api.admin["legal-documents"].$post({
          json: { type, content_md: trimmed, ...(reason.trim() ? { reason: reason.trim() } : {}) },
        }),
      ),
    { successToast: text.done },
  );
  const contentError = publish.fieldErrors.content_md;

  function changeType(next: LegalType) {
    setType(next);
    setContent(current[next]);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = mode === "write" ? "preview" : "write";
    setMode(next);
    tabRefs.current[next]?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmed = await confirm({
      title: text.title,
      description: text.body,
      confirmLabel: copy.publish,
      tone: "primary",
      details: [{ label: copy.type, value: adminCopy.labels.legalType[type] }],
    });
    if (!confirmed) return;
    if (await publish.run()) {
      setReason("");
      router.refresh();
    }
  }

  const tabIcon = { write: PencilLine, preview: Eye } as const;
  const tabLabel = { write: copy.write, preview: copy.preview } as const;

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:p-5"
      noValidate
    >
      <h2 className="font-semibold">{copy.publish}</h2>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="sm:w-72">
          <SelectField
            id="legal-type"
            label={copy.type}
            value={type}
            onChange={(event) => changeType(event.target.value as LegalType)}
            options={legalTypes.map((value) => ({ value, label: adminCopy.labels.legalType[value] }))}
          />
        </div>
        {published[type] ? <PublicLegalLink type={type} withLabel /> : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <Label htmlFor="legal-content">{copy.content}</Label>
          <div
            role="tablist"
            aria-label={copy.editorTabs}
            className="inline-flex rounded-md border border-border bg-muted p-0.5"
          >
            {modes.map((value) => {
              const Icon = tabIcon[value];
              const selected = mode === value;
              return (
                <button
                  key={value}
                  ref={(node) => {
                    tabRefs.current[value] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-${value}-tab`}
                  aria-selected={selected}
                  aria-controls={`${baseId}-${value}-panel`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setMode(value)}
                  onKeyDown={onTabKeyDown}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm text-muted-foreground transition-colors hover:text-foreground",
                    selected && "bg-background font-medium text-foreground shadow-sm",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {tabLabel[value]}
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="tabpanel"
          id={`${baseId}-write-panel`}
          aria-labelledby={`${baseId}-write-tab`}
          hidden={mode !== "write"}
        >
          <textarea
            id="legal-content"
            rows={18}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            aria-invalid={contentError ? true : undefined}
            aria-describedby={contentError ? "legal-content-error" : "legal-content-count"}
            className="block w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm leading-relaxed aria-[invalid=true]:border-destructive"
          />
        </div>

        <div
          role="tabpanel"
          id={`${baseId}-preview-panel`}
          aria-labelledby={`${baseId}-preview-tab`}
          hidden={mode !== "preview"}
          className="max-h-[32rem] min-h-[24rem] overflow-y-auto rounded-md border border-input bg-background"
        >
          <p className="border-b border-border bg-warning px-4 py-2 text-xs text-warning-foreground">
            {copy.previewDraft}
          </p>
          <article className="px-4 py-6 sm:px-8">
            <h1 className="text-3xl font-semibold">{adminCopy.labels.legalType[type]}</h1>
            <div className="mt-6">
              {trimmed ? (
                <Markdown source={content} />
              ) : (
                <p className="text-sm text-muted-foreground">{copy.previewEmpty}</p>
              )}
            </div>
          </article>
        </div>

        {contentError ? (
          <p id="legal-content-error" className="text-sm text-destructive">
            {contentError}
          </p>
        ) : (
          <p
            id="legal-content-count"
            className={cn(
              "text-xs text-muted-foreground",
              trimmed.length < MIN_CONTENT && "text-destructive",
            )}
          >
            {copy.characters(trimmed.length)}
          </p>
        )}
      </div>

      <FormField
        id="legal-reason"
        label={adminCopy.common.reasonOptional}
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {publish.error && !contentError ? <Alert variant="error">{publish.error}</Alert> : null}
      <div className="flex justify-end border-t border-border pt-4">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          disabled={publish.pending || trimmed.length < MIN_CONTENT}
        >
          {copy.publish}
        </Button>
      </div>
    </form>
  );
}

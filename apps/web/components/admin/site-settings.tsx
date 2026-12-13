"use client";

import { ImageIcon, ImageUp, Trash } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { BatchProgress, UploadIssues } from "@/components/upload/upload-ui";
import type { AdminSiteInfo } from "@/lib/api/admin";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { refreshSiteInfoCache } from "@/lib/cache-actions";
import { copy } from "@/lib/copy";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { IMAGE_ACCEPT, ImageFileError, prepareImage, progressFetch } from "@/lib/upload";

const text = adminCopy.site;
const cardClass = "rounded-lg border border-border bg-background p-4 sm:p-5";

export function SiteSettings({ site }: { site: AdminSiteInfo }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ContactForm site={site} />
      <WelcomeImageField initial={site.welcome_image?.medium ?? null} />
    </div>
  );
}

function ContactForm({ site }: { site: AdminSiteInfo }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [whatsapp, setWhatsapp] = useState(site.support_whatsapp ?? "");
  const [email, setEmail] = useState(site.support_email ?? "");
  const save = useAction(
    async () =>
      unwrap(
        api.admin.site.contact.$patch({
          json: { support_whatsapp: whatsapp.trim(), support_email: email.trim() },
        }),
      ),
    { successToast: text.contactSaved, errorToast: "unlessFieldErrors" },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmed = await confirm({
      title: text.contactConfirmTitle,
      description: text.contactConfirmBody,
      confirmLabel: adminCopy.common.save,
      tone: "primary",
      details: [
        { label: text.whatsapp, value: whatsapp.trim() || text.empty },
        { label: text.email, value: email.trim() || text.empty },
      ],
    });
    if (!confirmed) return;
    if (await save.run()) {
      await refreshSiteInfoCache();
      router.refresh();
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-labelledby="site-contact-title"
      className={`${cardClass} flex flex-col gap-4`}
      noValidate
    >
      <div>
        <h2 id="site-contact-title" className="text-base font-semibold">
          {text.contactTitle}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{text.contactBody}</p>
      </div>
      <FormField
        id="site-support-whatsapp"
        label={text.whatsapp}
        hint={text.whatsappHint}
        inputMode="tel"
        autoComplete="off"
        maxLength={20}
        value={whatsapp}
        onChange={(event) => setWhatsapp(event.target.value)}
        error={save.fieldErrors.support_whatsapp}
      />
      <FormField
        id="site-support-email"
        label={text.email}
        hint={text.emailHint}
        type="email"
        autoComplete="off"
        maxLength={254}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={save.fieldErrors.support_email}
      />
      <Button type="submit" className="w-full sm:w-auto sm:self-start" disabled={save.pending}>
        {save.pending ? copy.common.saving : adminCopy.common.save}
      </Button>
    </form>
  );
}

function WelcomeImageField({ initial }: { initial: string | null }) {
  const router = useRouter();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initial);
  const [percent, setPercent] = useState<number | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const upload = useAction(
    async (file: File) =>
      unwrap(api.admin.site["welcome-image"].$put({ form: { file } }, { fetch: progressFetch(setPercent) })),
    { successToast: text.welcomeSaved, errorToast: true },
  );
  const remove = useAction(async () => unwrap(api.admin.site["welcome-image"].$delete()), {
    successToast: text.welcomeRemoved,
    errorToast: true,
  });
  const busy = upload.pending || remove.pending;

  async function applied(next: string | null) {
    await refreshSiteInfoCache();
    setUrl(next);
    router.refresh();
  }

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
    if (result) await applied(result.data.welcome_image?.medium ?? null);
  }

  async function onRemove() {
    const confirmed = await confirm({
      title: text.welcomeRemoveTitle,
      description: text.welcomeRemoveBody,
      confirmLabel: text.welcomeRemove,
      tone: "danger",
    });
    if (!confirmed) return;
    const result = await remove.run();
    if (result) await applied(null);
  }

  return (
    <section aria-labelledby="site-welcome-title" className={`${cardClass} flex flex-col gap-4`}>
      <div>
        <h2 id="site-welcome-title" className="text-base font-semibold">
          {text.welcomeTitle}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{text.welcomeBody}</p>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {url ? (
          <img
            src={url}
            alt={text.welcomeAlt}
            className="aspect-[9/16] w-32 shrink-0 rounded-md bg-muted object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex aspect-[9/16] w-32 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground/70"
          >
            <ImageIcon className="size-6" strokeWidth={1.5} />
          </span>
        )}
        <div className="flex flex-col gap-2">
          {url ? null : <p className="text-sm text-muted-foreground">{text.welcomeNone}</p>}
          <input
            ref={input}
            id="site-welcome-image"
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            onChange={onChange}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => input.current?.click()} disabled={busy}>
              <ImageUp aria-hidden="true" className="size-4" />
              {upload.pending ? text.welcomeUploading : url ? text.welcomeReplace : text.welcomeChoose}
            </Button>
            {url ? (
              <Button type="button" size="sm" variant="outline" onClick={onRemove} disabled={busy}>
                <Trash aria-hidden="true" className="size-4" />
                {text.welcomeRemove}
              </Button>
            ) : null}
          </div>
          <p className="max-w-sm text-xs text-muted-foreground">{text.welcomeHint}</p>
          <BatchProgress percent={percent} label={text.welcomeTitle} />
          <UploadIssues issues={issue ? [issue] : []} />
        </div>
      </div>
    </section>
  );
}

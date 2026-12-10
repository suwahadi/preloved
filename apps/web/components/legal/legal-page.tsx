import { formatDateWib } from "@preloved/shared";
import { notFound } from "next/navigation";
import { publicApi } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import type { LegalType } from "@/lib/legal";
import { Markdown } from "@/lib/markdown";

export type { LegalType };

export async function loadLegalDocument(type: LegalType) {
  const response = await publicApi.legal[":type"].$get(
    { param: { type } },
    { init: { next: { revalidate: 60 } } },
  );
  if (!response.ok) return null;
  const body = await response.json();
  return "data" in body ? body.data : null;
}

export async function LegalPage({ type, title }: { type: LegalType; title: string }) {
  const document = await loadLegalDocument(type);
  if (!document) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {copy.legal.version(document.version, formatDateWib(document.published_at))}
      </p>
      <div className="mt-8">
        <Markdown source={document.content_md} omitTitle={title} />
      </div>
    </article>
  );
}

import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { BrandPillList } from "@/components/catalog/discovery";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyNote } from "@/components/ui/empty-note";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BRAND_DIRECTORY_LIMIT, type BrandSummary, loadBrandDirectory } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.brands.directoryTitle,
  alternates: { canonical: "/brands" },
};

async function loadDirectory(q: string | undefined): Promise<BrandSummary[] | null> {
  try {
    return await loadBrandDirectory(q);
  } catch {
    return null;
  }
}

export default async function BrandsPage({ searchParams }: { searchParams: SearchParams }) {
  const q =
    firstParam((await searchParams).q)
      ?.trim()
      .slice(0, 100) || undefined;
  const brands = await loadDirectory(q);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Breadcrumbs
        items={[
          { name: copy.product.breadcrumbHome, path: "/" },
          { name: copy.brands.directoryTitle, path: "/brands" },
        ]}
      />
      <h1 className="mt-2 text-2xl font-semibold">{copy.brands.directoryTitle}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{copy.brands.directoryIntro}</p>
      <search aria-label={copy.brands.searchLabel} className="mt-5">
        <form method="get" action="/brands" className="flex gap-2">
          <Label htmlFor="brand-search" className="sr-only">
            {copy.brands.searchLabel}
          </Label>
          <Input
            id="brand-search"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder={copy.brands.searchPlaceholder}
            maxLength={100}
            className="min-w-0 flex-1"
          />
          <Button type="submit" className="shrink-0">
            {copy.brands.searchSubmit}
          </Button>
        </form>
      </search>
      <div className="mt-6">
        {brands === null ? (
          <Alert variant="warning">{copy.brands.loadFailed}</Alert>
        ) : brands.length === 0 ? (
          <EmptyNote>{copy.brands.empty}</EmptyNote>
        ) : (
          <>
            <BrandPillList brands={brands} />
            {brands.length >= BRAND_DIRECTORY_LIMIT ? (
              <p className="mt-4 text-sm text-muted-foreground">
                {copy.brands.truncated(BRAND_DIRECTORY_LIMIT)}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

import { formatRupiah } from "@preloved/shared";
import { Button } from "@/components/ui/button";
import type { Facets } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { type ListingKey, type ListingQuery, listingHref } from "@/lib/listing-query";
import { cn } from "@/lib/utils";
import { FilterOverlay } from "./filter-overlay";
import { CollapsibleOptions, FilterSection, VISIBLE_OPTIONS } from "./filter-sidebar-parts";
import { ListingFilterForm, ListingLink } from "./listing-navigation";

type Option = { value: string; label: string; hex?: string };

type MultiKey = "brand" | "gender" | "size" | "condition" | "color" | "style";

function selectedValues(query: ListingQuery, key: ListingKey): string[] {
  return (query[key] ?? "").split(",").filter(Boolean);
}

function labelsOf(options: Option[], values: string[]): string | null {
  if (values.length === 0) return null;
  return values.map((value) => options.find((option) => option.value === value)?.label ?? value).join(", ");
}

function priceSummary(query: ListingQuery): string | null {
  const amount = (value: string | undefined) => {
    const number = Number(value);
    return value && Number.isFinite(number) && number >= 0 ? formatRupiah(number) : null;
  };
  const min = amount(query.min_price);
  const max = amount(query.max_price);
  if (min && max) return `${min} – ${max}`;
  if (min) return copy.catalog.filterOverlay.priceFrom(min);
  if (max) return copy.catalog.filterOverlay.priceUpTo(max);
  return null;
}

function hasHiddenSelection(options: Option[], values: string[]): boolean {
  return options.slice(VISIBLE_OPTIONS).some((option) => values.includes(option.value));
}

function CheckboxSection({
  name,
  options,
  query,
}: {
  name: MultiKey;
  options: Option[];
  query: ListingQuery;
}) {
  if (options.length === 0) return null;
  const values = selectedValues(query, name);
  const title = copy.catalog.facetTitles[name];
  return (
    <FilterSection title={title} summary={labelsOf(options, values)} defaultOpen={values.length > 0}>
      <fieldset>
        <legend className="sr-only">{title}</legend>
        <CollapsibleOptions initiallyExpanded={hasHiddenSelection(options, values)} className="gap-0.5">
          {options.map((option) => {
            const id = `filter-${name}-${option.value}`;
            return (
              <label
                key={option.value}
                htmlFor={id}
                className="flex min-h-9 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted"
              >
                <input
                  id={id}
                  type="checkbox"
                  name={name}
                  value={option.value}
                  defaultChecked={values.includes(option.value)}
                  className="size-4 shrink-0 accent-primary"
                />
                {option.hex ? (
                  <span
                    aria-hidden="true"
                    className="size-4 shrink-0 rounded-full border border-border"
                    style={{ backgroundColor: option.hex }}
                  />
                ) : null}
                <span className="flex-1">{option.label}</span>
              </label>
            );
          })}
        </CollapsibleOptions>
      </fieldset>
    </FilterSection>
  );
}

export function FilterPanel({
  path,
  query,
  facets,
  fixed,
  sorts,
  defaultSort,
}: {
  path: string;
  query: ListingQuery;
  facets: Facets | null;
  fixed: readonly ListingKey[];
  sorts: readonly string[];
  defaultSort: string;
}) {
  const hidden: ListingKey[] = ["q", "sort", "category"];
  const activeCount = (
    ["brand", "gender", "style", "size", "color", "condition", "province", "min_price", "max_price"] as const
  ).filter((key) => !fixed.includes(key) && query[key]).length;
  const categories = facets?.categories.filter((option) => option.parent !== null) ?? [];
  const showCategories = !fixed.includes("category") && categories.length > 0;
  const activeCategory = categories.find((option) => option.value === query.category);
  const activeProvince = facets?.provinces.find((option) => option.value === query.province);
  const price = priceSummary(query);
  const clearHref = listingHref(path, query.q ? { q: query.q } : {}, {});
  return (
    <>
      <FilterOverlay
        path={path}
        query={query}
        facets={facets}
        fixed={fixed}
        sorts={sorts}
        defaultSort={defaultSort}
        activeCount={activeCount}
      />
      <ListingFilterForm
        key={listingHref(path, query, {})}
        path={path}
        className="sticky top-20 hidden max-h-[calc(100dvh-9rem)] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-sm lg:flex"
        label={copy.catalog.filters}
      >
        {hidden
          .filter((key) => !fixed.includes(key) && query[key])
          .map((key) => (
            <input key={key} type="hidden" name={key} value={query[key]} />
          ))}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold">{copy.catalog.filters}</h2>
          {activeCount > 0 || query.category ? (
            <ListingLink
              href={clearHref}
              className="rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {copy.catalog.filterOverlay.reset}
            </ListingLink>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {showCategories ? (
            <FilterSection
              title={copy.catalog.facetTitles.category}
              summary={activeCategory?.label ?? null}
              defaultOpen
            >
              <nav aria-label={copy.catalog.facetTitles.category}>
                <CollapsibleOptions
                  initiallyExpanded={
                    categories.findIndex((option) => option.value === query.category) >= VISIBLE_OPTIONS
                  }
                  className="gap-0.5"
                >
                  {categories.map((option) => {
                    const active = query.category === option.value;
                    return (
                      <ListingLink
                        key={option.value}
                        href={listingHref(path, query, { category: active ? null : option.value })}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "flex min-h-9 items-center rounded-md px-2 text-sm hover:bg-muted",
                          active && "bg-primary/10 font-semibold text-primary",
                        )}
                      >
                        {option.label}
                      </ListingLink>
                    );
                  })}
                </CollapsibleOptions>
              </nav>
            </FilterSection>
          ) : null}
          {facets ? (
            <>
              {fixed.includes("brand") ? null : (
                <CheckboxSection name="brand" options={facets.brands} query={query} />
              )}
              <CheckboxSection name="gender" options={facets.genders} query={query} />
              <CheckboxSection name="size" options={facets.sizes} query={query} />
              <CheckboxSection name="condition" options={facets.conditions} query={query} />
              <CheckboxSection name="color" options={facets.colors} query={query} />
              <CheckboxSection name="style" options={facets.styles} query={query} />
              {facets.provinces.length > 0 ? (
                <FilterSection
                  title={copy.catalog.facetTitles.province}
                  summary={activeProvince?.label ?? null}
                  defaultOpen={Boolean(query.province)}
                >
                  <label className="flex flex-col gap-1.5 text-sm">
                    <span className="sr-only">{copy.catalog.facetTitles.province}</span>
                    <select
                      name="province"
                      defaultValue={query.province ?? ""}
                      className="h-10 rounded-md border border-border bg-background px-3"
                    >
                      <option value="">{copy.catalog.allProvinces}</option>
                      {facets.provinces.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </FilterSection>
              ) : null}
            </>
          ) : null}
          <FilterSection title={copy.catalog.facetTitles.price} summary={price} defaultOpen={price !== null}>
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="sr-only">{copy.catalog.facetTitles.price}</legend>
              <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                {copy.catalog.minPrice}
                <input
                  type="number"
                  name="min_price"
                  min={0}
                  step={1000}
                  inputMode="numeric"
                  defaultValue={query.min_price ?? ""}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                {copy.catalog.maxPrice}
                <input
                  type="number"
                  name="max_price"
                  min={0}
                  step={1000}
                  inputMode="numeric"
                  defaultValue={query.max_price ?? ""}
                  className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
                />
              </label>
            </fieldset>
          </FilterSection>
        </div>
        <div className="border-t border-border bg-background p-4">
          <Button type="submit" className="w-full">
            {copy.catalog.applyFilters}
          </Button>
        </div>
      </ListingFilterForm>
    </>
  );
}

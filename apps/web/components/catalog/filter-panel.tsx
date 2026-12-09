import { Button, buttonVariants } from "@/components/ui/button";
import type { Facets } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { type ListingKey, type ListingQuery, listingHref } from "@/lib/listing-query";
import { cn } from "@/lib/utils";
import { FilterOverlay } from "./filter-overlay";
import { ListingFilterForm, ListingLink } from "./listing-navigation";

type Option = { value: string; label: string; hex?: string };

function selectedSet(query: ListingQuery, key: ListingKey): Set<string> {
  return new Set((query[key] ?? "").split(",").filter(Boolean));
}

function CheckboxGroup({
  name,
  title,
  options,
  selected,
}: {
  name: ListingKey;
  title: string;
  options: Option[];
  selected: Set<string>;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-2 border-t border-border pt-4">
      <legend className="pb-2 text-sm font-semibold">{title}</legend>
      <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-1">
        {options.map((option) => {
          const id = `filter-${name}-${option.value}`;
          return (
            <label key={option.value} htmlFor={id} className="flex items-center gap-2 text-sm">
              <input
                id={id}
                type="checkbox"
                name={name}
                value={option.value}
                defaultChecked={selected.has(option.value)}
                className="size-4 accent-primary"
              />
              {option.hex ? (
                <span
                  aria-hidden="true"
                  className="size-3.5 rounded-full border border-border"
                  style={{ backgroundColor: option.hex }}
                />
              ) : null}
              <span className="flex-1">{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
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
  const showCategories = !fixed.includes("category") && facets && facets.categories.length > 0;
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
        className="hidden flex-col gap-4 lg:flex"
        label={copy.catalog.filters}
      >
        {hidden
          .filter((key) => !fixed.includes(key) && query[key])
          .map((key) => (
            <input key={key} type="hidden" name={key} value={query[key]} />
          ))}
        {showCategories ? (
          <nav aria-label={copy.catalog.facetTitles.category} className="flex flex-col gap-1.5">
            <p className="text-sm font-semibold">{copy.catalog.facetTitles.category}</p>
            {facets.categories
              .filter((option) => option.parent !== null)
              .slice(0, 20)
              .map((option) => (
                <ListingLink
                  key={option.value}
                  href={listingHref(path, query, {
                    category: query.category === option.value ? null : option.value,
                  })}
                  aria-current={query.category === option.value ? "true" : undefined}
                  className={cn(
                    "flex justify-between text-sm hover:underline",
                    query.category === option.value && "font-semibold text-primary",
                  )}
                >
                  <span>{option.label}</span>
                </ListingLink>
              ))}
          </nav>
        ) : null}
        {facets ? (
          <>
            {fixed.includes("brand") ? null : (
              <CheckboxGroup
                name="brand"
                title={copy.catalog.facetTitles.brand}
                options={facets.brands}
                selected={selectedSet(query, "brand")}
              />
            )}
            <CheckboxGroup
              name="gender"
              title={copy.catalog.facetTitles.gender}
              options={facets.genders}
              selected={selectedSet(query, "gender")}
            />
            <CheckboxGroup
              name="size"
              title={copy.catalog.facetTitles.size}
              options={facets.sizes}
              selected={selectedSet(query, "size")}
            />
            <CheckboxGroup
              name="condition"
              title={copy.catalog.facetTitles.condition}
              options={facets.conditions}
              selected={selectedSet(query, "condition")}
            />
            <CheckboxGroup
              name="color"
              title={copy.catalog.facetTitles.color}
              options={facets.colors}
              selected={selectedSet(query, "color")}
            />
            <CheckboxGroup
              name="style"
              title={copy.catalog.facetTitles.style}
              options={facets.styles}
              selected={selectedSet(query, "style")}
            />
            {facets.provinces.length > 0 ? (
              <label className="flex flex-col gap-2 border-t border-border pt-4 text-sm">
                <span className="font-semibold">{copy.catalog.facetTitles.province}</span>
                <select
                  name="province"
                  defaultValue={query.province ?? ""}
                  className="h-9 rounded-md border border-border bg-background px-2"
                >
                  <option value="">{copy.catalog.allProvinces}</option>
                  {facets.provinces.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </>
        ) : null}
        <fieldset className="flex flex-col gap-2 border-t border-border pt-4">
          <legend className="pb-2 text-sm font-semibold">{copy.catalog.facetTitles.price}</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              {copy.catalog.minPrice}
              <input
                type="number"
                name="min_price"
                min={0}
                step={1000}
                inputMode="numeric"
                defaultValue={query.min_price ?? ""}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              {copy.catalog.maxPrice}
              <input
                type="number"
                name="max_price"
                min={0}
                step={1000}
                inputMode="numeric"
                defaultValue={query.max_price ?? ""}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
              />
            </label>
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button type="submit" size="sm">
            {copy.catalog.applyFilters}
          </Button>
          <ListingLink
            href={listingHref(path, query.q ? { q: query.q } : {}, {})}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {copy.catalog.clearFilters}
          </ListingLink>
        </div>
      </ListingFilterForm>
    </>
  );
}

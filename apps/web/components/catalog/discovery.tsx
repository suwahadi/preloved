import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { BrandSummary, CategoryNode } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";

export function CategoryCards({
  categories,
  title = copy.home.categoriesTitle,
  className,
}: {
  categories: CategoryNode[];
  title?: string;
  className?: string;
}) {
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="categories-title" data-category-cards="" className={className}>
      <h2 id="categories-title" className="text-xl font-semibold">
        {title}
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              href={`/categories/${category.slug}`}
              className="group relative block aspect-[9/4] overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-muted to-zinc-300 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {category.image_url ? (
                <img
                  src={category.image_url}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                />
              ) : null}
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-white/10 via-black/5 to-black/50"
              />
              <span className="absolute inset-x-3 bottom-2.5 line-clamp-2 break-words text-base font-bold leading-tight text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.45)] sm:inset-x-4 sm:bottom-3 sm:text-lg">
                {category.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BrandPills({ brands, className }: { brands: BrandSummary[]; className?: string }) {
  if (brands.length === 0) return null;
  return (
    <section aria-labelledby="popular-brands-title" data-popular-brands="" className={className}>
      <div className="flex items-center gap-2">
        <h2 id="popular-brands-title" className="text-xl font-semibold">
          {copy.brands.popularTitle}
        </h2>
        <Link
          href="/brands"
          aria-label={copy.brands.seeAll}
          className="flex size-9 items-center justify-center rounded-full bg-muted text-foreground hover:bg-border"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
      <BrandPillList brands={brands} className="mt-4" />
    </section>
  );
}

export function BrandPillList({ brands, className }: { brands: BrandSummary[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {brands.map((brand) => (
        <li key={brand.id}>
          <Link
            href={`/brands/${brand.slug}`}
            className="inline-flex min-h-11 items-center gap-2.5 rounded-full bg-foreground py-1.5 pr-5 pl-1.5 text-base font-semibold text-background hover:bg-foreground/85"
          >
            <BrandLogo name={brand.name} logoUrl={brand.logo_url} className="size-8 text-xs" />
            <span data-brand-name="">{brand.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

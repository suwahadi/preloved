import Link from "next/link";
import type { ReactNode } from "react";
import { BrandPills, CategoryCards } from "@/components/catalog/discovery";
import { ProductGrid } from "@/components/catalog/product-card";
import { RecentlyViewed } from "@/components/catalog/recently-viewed";
import { HeroSlider } from "@/components/home/hero-slider";
import { JsonLd } from "@/components/seo/json-ld";
import { loadCategories, loadHeroSlides, loadPopularBrands, searchProducts } from "@/lib/api/catalog";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";

export const revalidate = 60;

async function productsBy(sort: "newest" | "popular") {
  const outcome = await searchProducts({ sort }, 8);
  return "result" in outcome ? outcome.result.data : [];
}

function Shelf({
  id,
  title,
  href,
  children,
}: {
  id: string;
  title: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="py-6">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 id={id} className="text-xl font-semibold">
          {title}
        </h2>
        <Link href={href} className="text-sm font-medium text-primary hover:underline">
          {copy.catalog.seeAll}
        </Link>
      </div>
      {children}
    </section>
  );
}

export default async function HomePage() {
  const [slides, categories, brands, latest, popular, me] = await Promise.all([
    loadHeroSlides(),
    loadCategories(),
    loadPopularBrands(),
    productsBy("newest"),
    productsBy("popular"),
    getCurrentUser(),
  ]);
  const signedIn = Boolean(me);
  return (
    <>
      {slides.length > 0 ? <HeroSlider slides={slides} /> : null}
      <div className="mx-auto max-w-6xl px-4">
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: copy.common.appName,
            url: publicEnv.appUrl,
            potentialAction: {
              "@type": "SearchAction",
              target: `${publicEnv.appUrl}/search?q={search_term_string}`,
              "query-input": "required name=search_term_string",
            },
          }}
        />
        {slides.length > 0 ? (
          <h1 className="sr-only">{copy.home.heroTitle}</h1>
        ) : (
          <section className="py-10 sm:py-14">
            <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
              {copy.home.heroTitle}
            </h1>
            <p className="mt-4 max-w-xl text-muted-foreground">{copy.home.heroBody}</p>
          </section>
        )}
        <CategoryCards categories={categories} className={slides.length > 0 ? "pt-8 pb-4" : "pb-4"} />
        <BrandPills brands={brands} className="pt-4 pb-4" />
        {latest.length > 0 ? (
          <Shelf id="latest-title" title={copy.catalog.latestTitle} href="/search?sort=newest">
            <ProductGrid products={latest} signedIn={signedIn} priorityCount={4} />
          </Shelf>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">{copy.home.comingSoon}</p>
        )}
        {popular.length > 0 ? (
          <Shelf id="popular-title" title={copy.catalog.popularTitle} href="/search?sort=popular">
            <ProductGrid products={popular} signedIn={signedIn} />
          </Shelf>
        ) : null}
        <RecentlyViewed />
      </div>
    </>
  );
}

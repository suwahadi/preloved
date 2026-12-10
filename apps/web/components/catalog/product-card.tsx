import { conditionLabels, formatRupiah } from "@preloved/shared";
import Link from "next/link";
import type { ProductCard as ProductCardData } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { FavoriteButton } from "./favorite-button";

function statusBadge(product: ProductCardData): string | null {
  if (product.status === "sold") return copy.catalog.sold;
  if (product.status === "reserved") return copy.catalog.reserved;
  if (product.seller.on_vacation) return copy.catalog.vacation;
  return null;
}

export function ProductCard({
  product,
  signedIn,
  priority = false,
}: {
  product: ProductCardData;
  signedIn: boolean;
  priority?: boolean;
}) {
  const badge = statusBadge(product);
  const location = product.location.city ?? product.location.province;
  return (
    <article className="group relative flex flex-col gap-2">
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-muted">
        {product.thumbnail ? (
          <img
            src={product.thumbnail.thumb}
            alt={product.title}
            width={product.thumbnail.width}
            height={product.thumbnail.height}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className={cn(
              "size-full object-cover transition-transform group-hover:scale-[1.02]",
              product.status === "sold" && "opacity-70",
            )}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
            {copy.catalog.noPhoto}
          </div>
        )}
        {badge ? (
          <span className="absolute left-2 top-2 rounded-full bg-foreground/85 px-2 py-0.5 text-xs font-medium text-background">
            {badge}
          </span>
        ) : null}
        <FavoriteButton
          productId={product.id}
          initialFavorited={product.is_favorited}
          initialCount={product.favorite_count}
          signedIn={signedIn}
          className="absolute bottom-2 right-2 z-10"
        />
      </div>
      <div className="flex flex-col gap-0.5 text-sm">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{formatRupiah(product.price)}</span>
          {product.original_price ? (
            <s className="text-xs text-muted-foreground">{formatRupiah(product.original_price)}</s>
          ) : null}
        </p>
        <h3 className="line-clamp-2 leading-snug">
          <Link
            href={`/products/${product.slug}`}
            className="after:absolute after:inset-0 after:content-['']"
          >
            {product.title}
          </Link>
        </h3>
        <p className="flex flex-wrap gap-x-1 text-xs text-muted-foreground">
          {[product.size.label, conditionLabels[product.condition], product.brand.name].map((part, index) => (
            <span key={part} className="max-w-full truncate">
              {index > 0 ? "· " : ""}
              {part}
            </span>
          ))}
        </p>
        {location ? <p className="text-xs text-muted-foreground">{location}</p> : null}
      </div>
    </article>
  );
}

export function ProductGrid({
  products,
  signedIn,
  priorityCount = 0,
  indexOffset = 0,
}: {
  products: ProductCardData[];
  signedIn: boolean;
  priorityCount?: number;
  indexOffset?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product, index) => (
        <li key={product.id} data-list-index={indexOffset + index} className="animate-content-in">
          <ProductCard product={product} signedIn={signedIn} priority={index < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

export function ProductRow({ products, signedIn }: { products: ProductCardData[]; signedIn: boolean }) {
  return (
    <ul className="-mx-4 grid snap-x snap-mandatory auto-cols-[44%] grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 pb-3 sm:auto-cols-[30%] lg:mx-0 lg:auto-cols-[calc((100%-2.25rem)/4)] lg:scroll-px-0 lg:px-0">
      {products.map((product) => (
        <li key={product.id} className="snap-start">
          <ProductCard product={product} signedIn={signedIn} />
        </li>
      ))}
    </ul>
  );
}

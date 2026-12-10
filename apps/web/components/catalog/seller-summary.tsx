import Link from "next/link";
import type { ProductDetail } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { Avatar } from "./avatar";

export function SellerSummary({ seller }: { seller: ProductDetail["seller_profile"] }) {
  return (
    <section aria-labelledby="seller-title" className="rounded-lg border border-border p-4">
      <h2 id="seller-title" className="sr-only">
        {copy.product.sellerTitle}
      </h2>
      <div className="flex items-center gap-3">
        <Avatar name={seller.name} url={seller.avatar_url} size={48} />
        <div data-seller-info="" className="min-w-0 flex-1 text-sm">
          <p className="truncate font-semibold">{seller.name}</p>
          <p className="text-muted-foreground">
            {seller.rating_average !== null && seller.rating_count > 0
              ? copy.product.rating(seller.rating_average, seller.rating_count)
              : copy.product.noRating}
          </p>
          {seller.city ? <p className="truncate text-muted-foreground">{seller.city}</p> : null}
        </div>
        {seller.username ? (
          <Link
            href={`/sellers/${seller.username}`}
            className="shrink-0 text-sm font-medium text-primary hover:underline"
          >
            {copy.product.viewShop}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

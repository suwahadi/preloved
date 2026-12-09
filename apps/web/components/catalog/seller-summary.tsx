import { formatDateWib } from "@preloved/shared";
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
        <div className="flex-1 text-sm">
          <p className="font-semibold">{seller.name}</p>
          <p className="text-muted-foreground">
            {seller.rating_average !== null && seller.rating_count > 0
              ? copy.product.rating(seller.rating_average, seller.rating_count)
              : copy.product.noRating}
          </p>
          <p className="text-xs text-muted-foreground">
            {copy.product.followers(seller.follower_count)} ·{" "}
            {copy.product.joined(formatDateWib(seller.joined_at))}
          </p>
        </div>
        {seller.username ? (
          <Link
            href={`/sellers/${seller.username}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {copy.product.viewShop}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

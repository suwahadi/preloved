import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/catalog/avatar";
import { CheckoutForm } from "@/components/orders/checkout-form";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { loadAddresses } from "@/lib/api/account";
import { loadCheckoutPreview } from "@/lib/api/orders";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.checkout.title,
  robots: { index: false, follow: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CheckoutPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const productId = firstParam(params.product) ?? "";
  const offerParam = firstParam(params.offer);
  if (!UUID.test(productId) || (offerParam && !UUID.test(offerParam))) notFound();
  const me = await getCurrentUser();
  const returnPath = `/checkout?product=${productId}${offerParam ? `&offer=${offerParam}` : ""}`;
  if (me && !me.flags.email_verified) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Alert variant="warning">{copy.checkout.verifyRequired}</Alert>
      </div>
    );
  }
  const [outcome, addresses] = await Promise.all([
    loadCheckoutPreview(productId, offerParam ?? null),
    loadAddresses(),
  ]);
  if (!outcome.preview) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
        <h1 className="text-2xl font-semibold">{copy.checkout.title}</h1>
        <Alert variant="error">{outcome.error || copy.checkout.unavailable}</Alert>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "self-start" })}>
          {copy.common.home}
        </Link>
      </div>
    );
  }
  const preview = outcome.preview;
  return (
    <div className="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold">{copy.checkout.title}</h1>
        <CheckoutForm preview={preview} addresses={addresses} returnPath={returnPath} />
      </div>
      <aside className="flex flex-col gap-3 self-start rounded-lg border border-border p-4">
        {preview.product.thumbnail ? (
          <img
            src={preview.product.thumbnail.medium}
            alt={preview.product.title}
            width={preview.product.thumbnail.width || 320}
            height={preview.product.thumbnail.height || 320}
            className="aspect-square w-full rounded-md object-cover"
          />
        ) : null}
        <Link href={`/products/${preview.product.slug}`} className="font-medium hover:underline">
          {preview.product.title}
        </Link>
        <p className="text-sm text-muted-foreground">
          {preview.product.brand} · {preview.product.size}
        </p>
        <div className="flex items-center gap-2 text-sm">
          <Avatar name={preview.seller.name} url={null} size={28} />
          <span>
            {copy.checkout.seller}: {preview.seller.name}
            {preview.seller.city ? ` · ${preview.seller.city}` : ""}
          </span>
        </div>
      </aside>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FocusPage } from "@/components/layout/focus-page";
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
      <FocusPage title={copy.checkout.title} backHref="/">
        <Alert variant="warning">{copy.checkout.verifyRequired}</Alert>
      </FocusPage>
    );
  }
  const [outcome, addresses] = await Promise.all([
    loadCheckoutPreview(productId, offerParam ?? null),
    loadAddresses(),
  ]);
  if (!outcome.preview) {
    return (
      <FocusPage title={copy.checkout.title} backHref="/">
        <Alert variant="error">{outcome.error || copy.checkout.unavailable}</Alert>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "self-start" })}>
          {copy.common.home}
        </Link>
      </FocusPage>
    );
  }
  return <CheckoutForm preview={outcome.preview} addresses={addresses} returnPath={returnPath} />;
}

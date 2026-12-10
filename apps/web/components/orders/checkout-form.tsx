"use client";

import { formatRupiah } from "@preloved/shared";
import { CreditCard, MapPin, Pencil, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useState } from "react";
import { FocusPage, FocusSection, PriceLine } from "@/components/layout/focus-page";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { track } from "@/lib/analytics";
import type { Address } from "@/lib/api/account";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { CheckoutPreview } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";
import { usePayment } from "./pay-button";

function addressLine(address: Address): string {
  return `${address.full_address}, ${address.district}, ${address.city.display_name}, ${address.province.name} ${address.postal_code}`;
}

export function IconBadge({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
      {children}
    </span>
  );
}

export function CheckoutProductCard({ preview }: { preview: CheckoutPreview }) {
  const product = preview.product;
  return (
    <FocusSection>
      <div className="flex gap-3">
        <div className="size-20 shrink-0 overflow-hidden rounded-md bg-muted">
          {product.thumbnail ? (
            <img
              src={product.thumbnail.thumb}
              alt=""
              width={80}
              height={80}
              className="size-full object-cover"
            />
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
          <Link href={`/products/${product.slug}`} className="line-clamp-2 font-medium hover:underline">
            {product.title}
          </Link>
          <p className="truncate text-muted-foreground">
            {product.brand} · {product.size}
          </p>
          <PriceLine
            price={formatRupiah(preview.item_price)}
            comparePrice={product.compare_price ? formatRupiah(product.compare_price) : null}
          />
        </div>
      </div>
    </FocusSection>
  );
}

export function CheckoutForm({
  preview,
  addresses,
  returnPath,
}: {
  preview: CheckoutPreview;
  addresses: Address[];
  returnPath: string;
}) {
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [addressId, setAddressId] = useState(
    () => addresses.find((address) => address.is_default_shipping)?.id ?? addresses[0]?.id ?? "",
  );
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);
  const payment = usePayment();
  const submit = useAction(async () =>
    unwrap(
      api.orders.checkout.$post({
        json: {
          product_id: preview.product.id,
          address_id: addressId,
          ...(preview.offer ? { offer_id: preview.offer.id } : {}),
        },
        header: { "idempotency-key": idempotencyKey },
      }),
    ),
  );

  async function onPay() {
    track("checkout_start");
    const result = await submit.run();
    if (!result) return;
    await payment.pay(result.data.order.order_number, result.data.snap_token, result.data.redirect_url);
  }

  const selected = addresses.find((address) => address.id === addressId) ?? null;
  const addAddressHref = `/account/addresses?next=${encodeURIComponent(returnPath)}`;
  const busy = submit.pending || payment.pending;
  const comparePrice = preview.product.compare_price;

  const bar = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-muted-foreground">{copy.checkout.totalDue}</span>
          <span data-checkout-total="" className="text-lg font-semibold">
            {formatRupiah(preview.total_amount)}
          </span>
        </div>
        <Button size="lg" className="shrink-0" disabled={busy || !addressId} onClick={onPay}>
          {busy ? copy.checkout.paying : copy.checkout.pay}
        </Button>
      </div>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-3.5 text-primary" />
        {copy.checkout.trust}
      </p>
    </div>
  );

  return (
    <FocusPage title={copy.checkout.title} backHref={`/products/${preview.product.slug}`} bar={bar}>
      <CheckoutProductCard preview={preview} />
      <FocusSection
        title={copy.checkout.address}
        labelId="checkout-address"
        action={
          selected ? (
            <button
              type="button"
              aria-label={copy.checkout.changeAddress}
              onClick={() => setPicking(true)}
              className="-m-2 flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil aria-hidden="true" className="size-4" />
            </button>
          ) : null
        }
      >
        {selected ? (
          <div className="flex gap-3 text-sm">
            <IconBadge>
              <MapPin aria-hidden="true" className="size-4" />
            </IconBadge>
            <div className="min-w-0">
              <p className="font-medium">
                {selected.recipient_name} · {selected.phone}
              </p>
              <p className="line-clamp-2 text-muted-foreground">{addressLine(selected)}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{copy.checkout.noAddress}</p>
            <Link
              href={addAddressHref}
              className={buttonVariants({ variant: "outline", className: "self-start" })}
            >
              {copy.checkout.addAddress}
            </Link>
          </div>
        )}
        {submit.fieldErrors.address_id ? (
          <p className="mt-2 text-sm text-destructive">{submit.fieldErrors.address_id}</p>
        ) : null}
      </FocusSection>
      <FocusSection title={copy.checkout.shippingTitle} labelId="checkout-shipping">
        <div className="flex gap-3 text-sm">
          <IconBadge>
            <Truck aria-hidden="true" className="size-4" />
          </IconBadge>
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline justify-between gap-2 font-medium">
              <span>{copy.checkout.shippingFlat}</span>
              <span className="shrink-0">
                {preview.shipping_cost > 0 ? formatRupiah(preview.shipping_cost) : copy.checkout.freeShipping}
              </span>
            </p>
            <p className="text-muted-foreground">{copy.checkout.shippingNote}</p>
          </div>
        </div>
      </FocusSection>
      <FocusSection title={copy.checkout.paymentTitle} labelId="checkout-payment">
        <div className="flex gap-3 text-sm">
          <IconBadge>
            <CreditCard aria-hidden="true" className="size-4" />
          </IconBadge>
          <div className="min-w-0">
            <p className="font-medium">{copy.checkout.paymentProvider}</p>
            <p className="text-muted-foreground">{copy.checkout.paymentNote}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {copy.checkout.expiryNote(preview.payment_expiry_minutes)}
            </p>
          </div>
        </div>
      </FocusSection>
      <FocusSection title={copy.checkout.priceTitle} labelId="checkout-price">
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">
            {preview.offer ? copy.checkout.oneItemOffer : copy.checkout.oneItem}
          </dt>
          <dd className="flex items-baseline justify-end gap-2 text-right">
            {comparePrice ? (
              <s className="text-xs text-muted-foreground">{formatRupiah(comparePrice)}</s>
            ) : null}
            <span>{formatRupiah(preview.item_price)}</span>
          </dd>
          <dt className="text-muted-foreground">{copy.checkout.shipping}</dt>
          <dd className="text-right">
            {preview.shipping_cost > 0 ? formatRupiah(preview.shipping_cost) : copy.checkout.freeShipping}
          </dd>
          <div className="col-span-2 flex items-baseline justify-between gap-3 border-t border-border pt-2 font-semibold">
            <dt>{copy.checkout.totalDue}</dt>
            <dd className="text-right">{formatRupiah(preview.total_amount)}</dd>
          </div>
        </dl>
      </FocusSection>
      {submit.error ? <Alert variant="error">{submit.error}</Alert> : null}
      {payment.error ? <Alert variant="error">{payment.error}</Alert> : null}
      <Sheet open={picking} onClose={closePicker} title={copy.checkout.chooseAddress}>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{copy.checkout.chooseAddress}</legend>
          {addresses.map((address) => (
            <label
              key={address.id}
              className={cn(
                "flex cursor-pointer gap-3 rounded-lg border border-border p-3 text-sm",
                address.id === addressId && "border-primary bg-primary/5",
              )}
            >
              <input
                type="radio"
                name="address"
                value={address.id}
                checked={address.id === addressId}
                onChange={() => {
                  setAddressId(address.id);
                  setPicking(false);
                }}
                className="mt-1 accent-primary"
              />
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">
                  {address.label} · {address.recipient_name} · {address.phone}
                </span>
                <span className="text-muted-foreground">{addressLine(address)}</span>
              </span>
            </label>
          ))}
          <Link href={addAddressHref} className={buttonVariants({ variant: "outline", className: "mt-1" })}>
            {copy.checkout.addAddress}
          </Link>
        </fieldset>
      </Sheet>
    </FocusPage>
  );
}

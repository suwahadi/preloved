"use client";

import { formatRupiah } from "@preloved/shared";
import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import type { Address } from "@/lib/api/account";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { CheckoutPreview } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";
import { usePayment } from "./pay-button";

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

  if (addresses.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="warning">{copy.checkout.noAddress}</Alert>
        <Link
          href={`/account/addresses?next=${encodeURIComponent(returnPath)}`}
          className={buttonVariants({ className: "self-start" })}
        >
          {copy.checkout.addAddress}
        </Link>
      </div>
    );
  }

  const busy = submit.pending || payment.pending;
  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">{copy.checkout.address}</legend>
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
              onChange={() => setAddressId(address.id)}
              className="mt-1"
            />
            <span className="flex flex-col">
              <span className="font-medium">
                {address.label} · {address.recipient_name} · {address.phone}
              </span>
              <span className="text-muted-foreground">
                {address.full_address}, {address.district}, {address.city.display_name},{" "}
                {address.province.name} {address.postal_code}
              </span>
            </span>
          </label>
        ))}
        <Link
          href={`/account/addresses?next=${encodeURIComponent(returnPath)}`}
          className="self-start text-sm text-primary hover:underline"
        >
          {copy.checkout.addAddress}
        </Link>
        {submit.fieldErrors.address_id ? (
          <p className="text-sm text-destructive">{submit.fieldErrors.address_id}</p>
        ) : null}
      </fieldset>
      <section
        aria-labelledby="checkout-summary"
        className="flex flex-col gap-2 rounded-lg border border-border p-4"
      >
        <h2 id="checkout-summary" className="text-lg font-semibold">
          {copy.checkout.summary}
        </h2>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          <dt>{preview.offer ? copy.checkout.offerPrice : copy.checkout.itemPrice}</dt>
          <dd className="text-right">{formatRupiah(preview.item_price)}</dd>
          <dt>{copy.checkout.shipping}</dt>
          <dd className="text-right">{formatRupiah(preview.shipping_cost)}</dd>
          <dt className="pt-2 font-semibold">{copy.checkout.total}</dt>
          <dd className="pt-2 text-right text-base font-semibold">{formatRupiah(preview.total_amount)}</dd>
        </dl>
        <p className="text-xs text-muted-foreground">
          {copy.checkout.expiryNote(preview.payment_expiry_minutes)}
        </p>
        <p className="text-xs text-muted-foreground">{copy.checkout.escrowNote}</p>
      </section>
      {submit.error ? <Alert variant="error">{submit.error}</Alert> : null}
      {payment.error ? <Alert variant="error">{payment.error}</Alert> : null}
      <Button size="lg" disabled={busy || !addressId} onClick={onPay}>
        {busy ? copy.checkout.paying : copy.checkout.pay}
      </Button>
    </div>
  );
}

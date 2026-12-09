"use client";

import { formatDateTimeWib, formatRupiah } from "@preloved/shared";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { track } from "@/lib/analytics";
import type { Offer } from "@/lib/api/chat-types";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { offerTone } from "@/lib/status-tones";

export function OfferCard({
  offer,
  minAmount,
  maxAmount,
  onChanged,
  checkoutHref = null,
}: {
  offer: Offer;
  minAmount: number;
  maxAmount: number;
  onChanged: () => void;
  checkoutHref?: string | null;
}) {
  const [countering, setCountering] = useState(false);
  const [amount, setAmount] = useState("");
  const confirm = useConfirm();
  const toast = useToast();
  const respond = useAction(async (action: "accept" | "reject" | "counter", value?: number) =>
    unwrap(
      api.offers[":id"].respond.$post({
        param: { id: offer.id },
        json: value === undefined ? { action } : { action, amount: value },
      }),
    ),
  );

  async function act(action: "accept" | "reject") {
    const dialog = action === "accept" ? copy.dialogs.acceptOffer : copy.dialogs.rejectOffer;
    const confirmed = await confirm({
      title: dialog.title,
      description: dialog.body,
      confirmLabel: dialog.action,
      tone: action === "accept" ? "primary" : "danger",
      details: [{ label: copy.offer.amount, value: formatRupiah(offer.amount) }],
    });
    if (!confirmed) return;
    if (await respond.run(action)) {
      toast.success(dialog.done);
      onChanged();
    }
  }

  async function submitCounter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await respond.run("counter", Number(amount))) {
      setCountering(false);
      setAmount("");
      toast.success(copy.dialogs.counterSent);
      onChanged();
    }
  }

  return (
    <div className="w-full max-w-xs rounded-lg border border-border bg-background p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {offer.offered_by_role === "buyer" ? copy.offer.fromBuyer : copy.offer.fromSeller}
        </p>
        <StatusBadge tone={offerTone[offer.status]}>{copy.offer.status[offer.status]}</StatusBadge>
      </div>
      <p className="mt-1 text-lg font-semibold">{formatRupiah(offer.amount)}</p>
      {offer.status === "pending" ? (
        <p className="text-xs text-muted-foreground">
          {copy.offer.expiresAt(formatDateTimeWib(offer.expires_at))}
        </p>
      ) : null}
      {offer.status === "accepted" ? (
        <p className="text-xs text-muted-foreground">
          {copy.offer.acceptedUntil(formatDateTimeWib(offer.expires_at))}
        </p>
      ) : null}
      {offer.status === "accepted" && checkoutHref ? (
        <Link href={checkoutHref} className={buttonVariants({ size: "sm", className: "mt-3" })}>
          {copy.offer.checkoutWithOffer}
        </Link>
      ) : null}
      {respond.error && !respond.fieldErrors.amount ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {respond.error}
        </p>
      ) : null}
      {offer.can_respond && !countering ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={respond.pending} onClick={() => act("accept")}>
            {copy.offer.accept}
          </Button>
          <Button size="sm" variant="outline" disabled={respond.pending} onClick={() => act("reject")}>
            {copy.offer.reject}
          </Button>
          {offer.can_counter ? (
            <Button size="sm" variant="ghost" disabled={respond.pending} onClick={() => setCountering(true)}>
              {copy.offer.counter}
            </Button>
          ) : null}
        </div>
      ) : null}
      {offer.status === "pending" && !offer.can_respond ? (
        <p className="mt-2 text-xs text-muted-foreground">{copy.offer.waiting}</p>
      ) : null}
      {countering ? (
        <form onSubmit={submitCounter} className="mt-3 flex flex-col gap-2" noValidate>
          <FormField
            id={`counter-${offer.id}`}
            type="number"
            inputMode="numeric"
            label={copy.offer.counterAmount}
            min={minAmount}
            max={maxAmount}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            hint={copy.offer.range(formatRupiah(minAmount), formatRupiah(maxAmount))}
            error={respond.fieldErrors.amount}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={respond.pending || !amount}>
              {copy.offer.counter}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCountering(false)}>
              {copy.offer.cancel}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function OfferComposer({
  productId,
  minAmount,
  maxAmount,
  onCreated,
  autoFocus = false,
}: {
  productId: string;
  minAmount: number;
  maxAmount: number;
  onCreated: () => void;
  autoFocus?: boolean;
}) {
  const [amount, setAmount] = useState("");
  const toast = useToast();
  const create = useAction(async (value: number) =>
    unwrap(api.products[":id"].offers.$post({ param: { id: productId }, json: { amount: value } })),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await create.run(Number(amount))) {
      track("offer_create");
      setAmount("");
      toast.success(copy.dialogs.offerSent);
      onCreated();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 rounded-lg border border-border p-3" noValidate>
      {create.error && !create.fieldErrors.amount ? (
        <p role="alert" className="text-xs text-destructive">
          {create.error}
        </p>
      ) : null}
      <FormField
        id="offer-amount"
        type="number"
        inputMode="numeric"
        label={copy.offer.amount}
        min={minAmount}
        max={maxAmount}
        value={amount}
        autoFocus={autoFocus}
        onChange={(event) => setAmount(event.target.value)}
        hint={copy.offer.range(formatRupiah(minAmount), formatRupiah(maxAmount))}
        error={create.fieldErrors.amount}
      />
      <Button type="submit" size="sm" disabled={create.pending || !amount}>
        {copy.offer.create}
      </Button>
    </form>
  );
}

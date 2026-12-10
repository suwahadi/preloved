"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNonce } from "@/components/providers/nonce-provider";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api/client";
import { copy } from "@/lib/copy";
import { paySnap } from "@/lib/snap";

export async function syncPayment(orderNumber: string): Promise<void> {
  try {
    await api.orders[":orderNumber"]["sync-payment"].$post({ param: { orderNumber } });
  } catch {
    return;
  }
}

export function usePayment() {
  const nonce = useNonce();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay(orderNumber: string, token: string | null, redirectUrl: string | null) {
    setError(null);
    setPending(true);
    try {
      if (!token) throw new Error("missing token");
      const result = await paySnap(token, nonce);
      if (result === "success") track("payment_success");
      await syncPayment(orderNumber);
      const reachedPayment = result === "success" || result === "pending";
      router.push(
        reachedPayment
          ? `/checkout/success?order=${encodeURIComponent(orderNumber)}`
          : `/account/orders/${orderNumber}`,
      );
      router.refresh();
    } catch {
      if (redirectUrl) {
        window.location.assign(redirectUrl);
        return;
      }
      setError(copy.checkout.snapUnavailable);
    } finally {
      setPending(false);
    }
  }

  return { pay, pending, error };
}

export function PayButton({
  orderNumber,
  token,
  redirectUrl,
}: {
  orderNumber: string;
  token: string | null;
  redirectUrl: string | null;
}) {
  const { pay, pending, error } = usePayment();
  return (
    <div className="flex flex-col gap-1">
      <Button disabled={pending} onClick={() => pay(orderNumber, token, redirectUrl)}>
        {pending ? copy.checkout.paying : copy.orders.payNow}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

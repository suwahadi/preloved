"use client";

import { Handshake, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { loginHref, withIntent } from "@/lib/navigation";

const responsiveButtonClass = "flex-1 sm:flex-none";

export function StartChatButtons({
  productId,
  productSlug,
  signedIn,
  canOffer,
}: {
  productId: string;
  productSlug: string;
  signedIn: boolean;
  canOffer: boolean;
}) {
  const router = useRouter();
  const start = useAction(async () => unwrap(api.conversations.$post({ json: { product_id: productId } })));

  if (!signedIn) {
    const productPath = `/products/${productSlug}`;
    return (
      <div className="flex gap-2">
        <Link
          href={loginHref(withIntent(productPath, "chat", productId))}
          className={buttonVariants({ variant: "outline", className: responsiveButtonClass })}
        >
          <MessageCircle aria-hidden="true" className="size-4" />
          {copy.inbox.startChat}
        </Link>
        {canOffer ? (
          <Link
            href={loginHref(withIntent(productPath, "offer", productId))}
            className={buttonVariants({ variant: "outline", className: responsiveButtonClass })}
          >
            <Handshake aria-hidden="true" className="size-4" />
            {copy.inbox.makeOffer}
          </Link>
        ) : null}
      </div>
    );
  }

  async function open(withOffer: boolean) {
    const result = await start.run();
    if (result) router.push(`/inbox/${result.data.id}${withOffer ? "?offer=1" : ""}`);
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <Button
          variant="outline"
          className={responsiveButtonClass}
          disabled={start.pending}
          onClick={() => open(false)}
        >
          <MessageCircle aria-hidden="true" className="size-4" />
          {copy.inbox.startChat}
        </Button>
        {canOffer ? (
          <Button
            variant="outline"
            className={responsiveButtonClass}
            disabled={start.pending}
            onClick={() => open(true)}
          >
            <Handshake aria-hidden="true" className="size-4" />
            {copy.inbox.makeOffer}
          </Button>
        ) : null}
      </div>
      {start.error ? (
        <p role="alert" className="text-xs text-destructive">
          {start.error}
        </p>
      ) : null}
    </div>
  );
}

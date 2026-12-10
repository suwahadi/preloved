"use client";

import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function useStartChat(productId: string) {
  const router = useRouter();
  const start = useAction(async () => unwrap(api.conversations.$post({ json: { product_id: productId } })), {
    errorToast: true,
  });
  async function open() {
    const result = await start.run();
    if (result) router.push(`/inbox/${result.data.id}`);
  }
  return { open, pending: start.pending };
}

export function ChatSellerButton({ productId }: { productId: string }) {
  const chat = useStartChat(productId);
  return (
    <Button variant="outline" size="sm" className="shrink-0" disabled={chat.pending} onClick={chat.open}>
      <MessageCircle aria-hidden="true" className="size-4" />
      {copy.orders.chat}
    </Button>
  );
}

"use client";

import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function useOrderChat(orderNumber: string) {
  const router = useRouter();
  const start = useAction(
    async () => unwrap(api.conversations["from-order"].$post({ json: { order_number: orderNumber } })),
    { errorToast: true },
  );
  async function open() {
    const result = await start.run();
    if (result) router.push(`/inbox/${result.data.id}`);
  }
  return { open, pending: start.pending };
}

export function OrderChatButton({ orderNumber }: { orderNumber: string }) {
  const chat = useOrderChat(orderNumber);
  return (
    <Button variant="outline" size="sm" className="shrink-0" disabled={chat.pending} onClick={chat.open}>
      <MessageCircle aria-hidden="true" className="size-4" />
      {copy.orders.chat}
    </Button>
  );
}

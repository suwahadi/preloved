"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function BlockButton({
  userId,
  initialBlocked,
  size = "sm",
}: {
  userId: string;
  initialBlocked: boolean;
  size?: "sm" | "default";
}) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(initialBlocked);
  const toggle = useAction(async (next: boolean) =>
    next
      ? unwrap(api.users.me.blocks[":userId"].$put({ param: { userId } }))
      : unwrap(api.users.me.blocks[":userId"].$delete({ param: { userId } })),
  );

  async function onClick() {
    const next = !blocked;
    if (next && !window.confirm(copy.blocks.confirmBlock)) return;
    const result = await toggle.run(next);
    if (result) {
      setBlocked(result.data.blocked);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" size={size} disabled={toggle.pending} onClick={onClick}>
        {blocked ? copy.blocks.unblock : copy.blocks.block}
      </Button>
      {toggle.error ? (
        <p role="alert" className="text-xs text-destructive">
          {toggle.error}
        </p>
      ) : null}
    </div>
  );
}

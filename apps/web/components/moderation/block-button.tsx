"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function useBlockToggle(userId: string, initialBlocked: boolean) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(initialBlocked);
  const confirm = useConfirm();
  const text = copy.dialogs.block;
  const toggle = useAction(
    async (next: boolean) =>
      next
        ? unwrap(api.users.me.blocks[":userId"].$put({ param: { userId } }))
        : unwrap(api.users.me.blocks[":userId"].$delete({ param: { userId } })),
    { successToast: (result) => (result.data.blocked ? text.done : text.undone), errorToast: true },
  );

  async function run() {
    const next = !blocked;
    if (next) {
      const confirmed = await confirm({
        title: text.title,
        description: text.body,
        confirmLabel: text.action,
        tone: "danger",
      });
      if (!confirmed) return;
    }
    const result = await toggle.run(next);
    if (result) {
      setBlocked(result.data.blocked);
      router.refresh();
    }
  }

  return {
    blocked,
    pending: toggle.pending,
    label: blocked ? copy.blocks.unblock : copy.blocks.block,
    run,
  };
}

export function BlockButton({
  userId,
  initialBlocked,
  size = "sm",
}: {
  userId: string;
  initialBlocked: boolean;
  size?: "sm" | "default";
}) {
  const block = useBlockToggle(userId, initialBlocked);
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" size={size} disabled={block.pending} onClick={block.run}>
        {block.label}
      </Button>
    </div>
  );
}

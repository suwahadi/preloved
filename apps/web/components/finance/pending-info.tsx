"use client";

import { CircleHelp } from "lucide-react";
import { useCallback, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { copy } from "@/lib/copy";

export function PendingInfo() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={copy.wallet.pendingInfo}
        className="-m-1.5 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
      >
        <CircleHelp aria-hidden="true" className="size-4" />
      </button>
      <Sheet open={open} onClose={close} title={copy.wallet.pendingInfo}>
        <p className="text-sm leading-relaxed text-muted-foreground">{copy.wallet.pendingHint}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{copy.wallet.pendingExplain}</p>
      </Sheet>
    </>
  );
}

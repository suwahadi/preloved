"use client";

import { ChevronRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { copy } from "@/lib/copy";

export function PurchaseProtection() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const text = copy.product.protection;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex w-full items-center gap-3 rounded-lg border border-border bg-background p-4 text-left transition-colors hover:bg-muted"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <ShieldCheck aria-hidden="true" className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold">{text.title}</span>
          <span className="text-xs leading-relaxed text-muted-foreground">{text.summary}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
      <Sheet open={open} onClose={close} title={text.sheetTitle}>
        <ProtectionDetails />
      </Sheet>
    </>
  );
}

export function ProtectionDetails() {
  const text = copy.product.protection;
  return (
    <>
      <ol className="flex flex-col gap-4">
        {text.points.map((point, index) => (
          <li key={point.title} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {index + 1}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{point.title}</span>
              <span className="text-sm leading-relaxed text-muted-foreground">{point.body}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">{text.note}</p>
      <Link href="/terms" className="text-sm font-medium text-primary hover:underline">
        {text.terms}
      </Link>
    </>
  );
}

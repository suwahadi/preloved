"use client";

import { Share2 } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export function ShareButton({ title, className }: { title: string; className?: string }) {
  const toast = useToast();

  async function share() {
    const url = `${window.location.origin}${window.location.pathname}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(copy.product.shareCopied);
    } catch {
      toast.error(copy.product.shareFailed);
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label={copy.product.share}
      title={copy.product.share}
      className={cn("inline-flex items-center justify-center", className)}
    >
      <Share2 aria-hidden="true" className="size-4" />
    </button>
  );
}

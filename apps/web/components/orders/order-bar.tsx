"use client";

import { EllipsisVertical, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { useDismiss } from "@/lib/hooks/use-dismiss";
import { cn } from "@/lib/utils";

export type OrderMenuItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onSelect?: () => void;
  disabled?: boolean;
  hint?: string;
  danger?: boolean;
};

const menuItemClass =
  "flex w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:hover:bg-transparent";

function ItemContent({ item }: { item: OrderMenuItem }) {
  const Icon = item.icon;
  return (
    <>
      <Icon
        aria-hidden="true"
        className={cn("mt-0.5 size-4 shrink-0", item.danger ? "text-destructive" : "text-muted-foreground")}
      />
      <span className="flex min-w-0 flex-col">
        <span className={cn(item.danger && "text-destructive", item.disabled && "text-muted-foreground")}>
          {item.label}
        </span>
        {item.hint ? <span className="text-xs text-muted-foreground">{item.hint}</span> : null}
      </span>
    </>
  );
}

export function OrderBar({
  primary,
  items,
  notice,
}: {
  primary: ReactNode;
  items: OrderMenuItem[];
  notice?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, containerRef, triggerRef);

  return (
    <div className="flex flex-col gap-2">
      {notice}
      <div ref={containerRef} className="relative flex items-center gap-2">
        {primary}
        {items.length > 0 ? (
          <>
            <Button
              ref={triggerRef}
              variant="outline"
              size="lg"
              className="w-11 shrink-0 px-0"
              aria-label={copy.orders.moreActions}
              aria-expanded={open}
              aria-controls={menuId}
              onClick={() => setOpen((value) => !value)}
            >
              <EllipsisVertical aria-hidden="true" className="size-5" />
            </Button>
            <div
              id={menuId}
              hidden={!open}
              className="absolute bottom-full right-0 z-40 mb-2 w-64 rounded-lg border border-border bg-background p-1 shadow-lg"
            >
              {items.map((item) =>
                item.href && !item.disabled ? (
                  <Link key={item.key} href={item.href} className={menuItemClass} onClick={close}>
                    <ItemContent item={item} />
                  </Link>
                ) : (
                  <button
                    key={item.key}
                    type="button"
                    className={menuItemClass}
                    disabled={item.disabled}
                    onClick={() => {
                      close();
                      item.onSelect?.();
                    }}
                  >
                    <ItemContent item={item} />
                  </button>
                ),
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

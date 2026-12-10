"use client";

import { Ban, EllipsisVertical, Flag } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { useBlockToggle } from "@/components/moderation/block-button";
import { ReportButton, type ReportDialogHandle } from "@/components/moderation/report-button";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { useDismiss } from "@/lib/hooks/use-dismiss";
import { cn } from "@/lib/utils";

const menuItemClass =
  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:opacity-50";

export function ThreadActions({ userId, initialBlocked }: { userId: string; initialBlocked: boolean }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reportRef = useRef<ReportDialogHandle>(null);
  const panelId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, containerRef, triggerRef);
  const block = useBlockToggle(userId, initialBlocked);

  function report() {
    setOpen(false);
    reportRef.current?.open();
  }

  function toggleBlock() {
    setOpen(false);
    void block.run();
  }

  return (
    <div className="flex items-center gap-3">
      <ReportButton ref={reportRef} targetType="user" targetId={userId} className="max-sm:hidden" />
      <Button
        variant="outline"
        size="sm"
        className="max-sm:hidden"
        disabled={block.pending}
        onClick={block.run}
      >
        {block.label}
      </Button>
      <div ref={containerRef} className="relative sm:hidden">
        <button
          ref={triggerRef}
          type="button"
          aria-label={copy.inbox.moreActions}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <EllipsisVertical aria-hidden="true" className="size-5" />
        </button>
        <div
          id={panelId}
          hidden={!open}
          className="absolute right-0 top-full z-40 mt-1 w-52 rounded-lg border border-border bg-background p-1 shadow-lg"
        >
          <button type="button" className={menuItemClass} onClick={report}>
            <Flag aria-hidden="true" className="size-4 text-muted-foreground" />
            {copy.report.targets.user}
          </button>
          <button
            type="button"
            className={cn(menuItemClass, "text-destructive")}
            disabled={block.pending}
            onClick={toggleBlock}
          >
            <Ban aria-hidden="true" className="size-4" />
            {block.label}
          </button>
        </div>
      </div>
    </div>
  );
}

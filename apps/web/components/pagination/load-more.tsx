"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { isPlainClick, useListingNavigation } from "@/components/catalog/listing-navigation";
import { buttonVariants } from "@/components/ui/button";
import { SkeletonRegion } from "@/components/ui/skeleton";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export type LoadMoreNoun = Exclude<keyof typeof copy.loadMore, "action">;

export function LoadMore({
  nextHref,
  shown,
  total,
  totalPages,
  noun,
  placeholder,
}: {
  nextHref: string | null;
  shown: number;
  total: number;
  totalPages: number;
  noun: LoadMoreNoun;
  placeholder: ReactNode;
}) {
  const text = copy.loadMore[noun];
  const { pendingKind, navigate } = useListingNavigation();
  const focusFrom = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const loading = pendingKind === "more";

  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || shown <= from) return;
    focusFrom.current = null;
    setAnnouncement(text.loaded(shown - from));
    document.querySelector<HTMLElement>(`[data-list-index="${from}"] a[href]`)?.focus();
  }, [shown, text]);

  if (totalPages <= 1) return null;
  return (
    <div className="mt-8 flex flex-col items-center gap-3" data-load-more="">
      {loading ? (
        <SkeletonRegion label={text.loading} className="-mt-2 mb-4 w-full">
          {placeholder}
        </SkeletonRegion>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {nextHref || shown < total ? text.showing(shown, total) : text.allShown}
      </p>
      {nextHref ? (
        <Link
          href={nextHref}
          rel="next"
          scroll={false}
          aria-disabled={loading || undefined}
          className={cn(buttonVariants({ variant: "outline" }), "min-w-40", loading && "cursor-progress")}
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            if (loading) return;
            focusFrom.current = shown;
            navigate(nextHref, { kind: "more" });
          }}
        >
          {loading ? (
            <>
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              {text.loading}
            </>
          ) : (
            copy.loadMore.action
          )}
        </Link>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

"use client";

import { Bell, MessageCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { useEventStreamContext } from "./event-stream";

export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute -right-1 -top-1 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-4 text-destructive-foreground",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function HeaderBadges() {
  const { counts, refreshCounts } = useEventStreamContext();
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) refreshCounts();
  }, [pathname, refreshCounts]);
  const linkClass = buttonVariants({ variant: "ghost", size: "sm", className: "relative px-2" });
  return (
    <>
      <Link
        href="/inbox"
        aria-label={copy.notifications.inbox(counts.conversations)}
        className={cn(linkClass, "hidden sm:inline-flex")}
      >
        <MessageCircle aria-hidden="true" className="size-5" />
        <CountBadge count={counts.conversations} />
      </Link>
      <Link
        href="/notifications"
        aria-label={copy.notifications.bell(counts.notifications)}
        className={linkClass}
      >
        <Bell aria-hidden="true" className="size-5" />
        <CountBadge count={counts.notifications} />
      </Link>
    </>
  );
}

export function InboxNavIcon({ className }: { className?: string; "aria-hidden"?: "true" | boolean }) {
  const { counts } = useEventStreamContext();
  return (
    <span className="relative">
      <MessageCircle aria-hidden="true" className={className ?? "size-5"} />
      <CountBadge count={counts.conversations} />
    </span>
  );
}

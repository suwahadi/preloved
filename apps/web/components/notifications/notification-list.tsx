"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEventStreamContext } from "@/components/realtime/event-stream";
import { ListRowsSkeleton } from "@/components/skeletons/lists";
import { Button } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { SkeletonRegion } from "@/components/ui/skeleton";
import type { AppNotification } from "@/lib/api/chat-types";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { safeNextPath } from "@/lib/navigation";
import { mergeNotifications } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const PAGE_SIZE = "30";

export function NotificationCenter({
  title,
  items,
  nextCursor,
  unread,
}: {
  title: string;
  items: AppNotification[];
  nextCursor: string | null;
  unread: number;
}) {
  const router = useRouter();
  const { refreshCounts } = useEventStreamContext();
  const [loaded, setLoaded] = useState<AppNotification[]>([]);
  const [fetchedCursor, setFetchedCursor] = useState<string | null | undefined>(undefined);
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const focusFrom = useRef<number | null>(null);
  const merged = useMemo(() => mergeNotifications(items, loaded), [items, loaded]);
  const cursor = fetchedCursor === undefined ? nextCursor : fetchedCursor;
  const text = copy.loadMore.notifications;

  const markAll = useAction(async () => unwrap(api.notifications.read.$post({ json: { all: true } })));

  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || merged.length <= from) return;
    focusFrom.current = null;
    setAnnouncement(text.loaded(merged.length - from));
    document.querySelector<HTMLElement>(`[data-list-index="${from}"] button`)?.focus();
  }, [merged.length, text]);

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setLoadError(false);
    try {
      const page = await unwrap(api.notifications.$get({ query: { limit: PAGE_SIZE, cursor } }));
      focusFrom.current = merged.length;
      setLoaded((previous) => mergeNotifications(page.data, mergeNotifications(merged, previous)));
      setFetchedCursor(page.meta.next_cursor);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  async function open(notification: AppNotification) {
    if (!isRead(notification)) {
      try {
        await unwrap(api.notifications.read.$post({ json: { ids: [notification.id] } }));
        setReadIds((previous) => new Set(previous).add(notification.id));
        refreshCounts();
      } catch {
        router.refresh();
      }
    }
    const href = typeof notification.data.url === "string" ? safeNextPath(notification.data.url, "") : "";
    if (href) router.push(href);
    else router.refresh();
  }

  function isRead(notification: AppNotification): boolean {
    return Boolean(notification.read_at) || readIds.has(notification.id);
  }

  const unreadShown = merged.some((notification) => !isRead(notification));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <div className="flex flex-col items-end gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={(unread === 0 && !unreadShown) || markAll.pending}
            onClick={async () => {
              if (await markAll.run()) {
                setReadIds(new Set(merged.map((notification) => notification.id)));
                refreshCounts();
                router.refresh();
              }
            }}
          >
            {copy.notifications.markAll}
          </Button>
          {markAll.error ? (
            <p role="alert" className="text-xs text-destructive">
              {markAll.error}
            </p>
          ) : null}
        </div>
      </div>
      {merged.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          {copy.notifications.empty}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {merged.map((notification, index) => {
            const read = isRead(notification);
            return (
              <li key={notification.id} data-list-index={index} className="animate-content-in">
                <button
                  type="button"
                  onClick={() => open(notification)}
                  className={cn(
                    "flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-muted",
                    !read && "bg-primary/5",
                  )}
                >
                  <span className="flex items-center gap-2">
                    {read ? null : (
                      <span className="size-2 shrink-0 rounded-full bg-primary">
                        <span className="sr-only">{copy.notifications.unreadLabel}</span>
                      </span>
                    )}
                    <span className="text-sm font-medium">{notification.title}</span>
                  </span>
                  <span className="text-sm text-muted-foreground">{notification.body}</span>
                  <RelativeTime value={notification.created_at} className="text-xs text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {loading ? (
        <SkeletonRegion label={text.loading} className="w-full">
          <ListRowsSkeleton rows={3} withThumb={false} />
        </SkeletonRegion>
      ) : null}
      {loadError ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {copy.notifications.loadFailed}
        </p>
      ) : null}
      {cursor ? (
        <Button
          variant="outline"
          className={cn("min-w-40 self-center", loading && "cursor-progress")}
          aria-disabled={loading || undefined}
          onClick={loadMore}
        >
          {loading ? (
            <>
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              {text.loading}
            </>
          ) : (
            copy.loadMore.action
          )}
        </Button>
      ) : merged.length > Number(PAGE_SIZE) ? (
        <p className="text-center text-sm text-muted-foreground">{text.allShown}</p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

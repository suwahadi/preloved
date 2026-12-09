"use client";

import { formatRelativeTime } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { useEventStreamContext } from "@/components/realtime/event-stream";
import { Button } from "@/components/ui/button";
import type { AppNotification } from "@/lib/api/chat-types";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { safeNextPath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const { refreshCounts } = useEventStreamContext();
  const markAll = useAction(async () => unwrap(api.notifications.read.$post({ json: { all: true } })));
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={disabled || markAll.pending}
        onClick={async () => {
          if (await markAll.run()) {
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
  );
}

export function NotificationList({ items }: { items: AppNotification[] }) {
  const router = useRouter();
  const { refreshCounts } = useEventStreamContext();

  async function open(notification: AppNotification) {
    if (!notification.read_at) {
      try {
        await unwrap(api.notifications.read.$post({ json: { ids: [notification.id] } }));
        refreshCounts();
      } catch {
        router.refresh();
      }
    }
    const href = typeof notification.data.url === "string" ? safeNextPath(notification.data.url, "") : "";
    if (href) router.push(href);
    else router.refresh();
  }

  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {items.map((notification) => (
        <li key={notification.id}>
          <button
            type="button"
            onClick={() => open(notification)}
            className={cn(
              "flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-muted",
              !notification.read_at && "bg-primary/5",
            )}
          >
            <span className="flex items-center gap-2">
              {notification.read_at ? null : (
                <span className="size-2 shrink-0 rounded-full bg-primary">
                  <span className="sr-only">{copy.notifications.unreadLabel}</span>
                </span>
              )}
              <span className="text-sm font-medium">{notification.title}</span>
            </span>
            <span className="text-sm text-muted-foreground">{notification.body}</span>
            <time dateTime={notification.created_at} className="text-xs text-muted-foreground">
              {formatRelativeTime(notification.created_at)}
            </time>
          </button>
        </li>
      ))}
    </ul>
  );
}

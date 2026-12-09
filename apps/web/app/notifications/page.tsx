import type { Metadata } from "next";
import Link from "next/link";
import { MarkAllReadButton, NotificationList } from "@/components/notifications/notification-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { buttonVariants } from "@/components/ui/button";
import { loadNotifications } from "@/lib/api/chat";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.notifications.title,
  robots: { index: false, follow: false },
};

export default async function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  const cursor = firstParam((await searchParams).cursor);
  const page = await loadNotifications(cursor);
  const hasUnread = page.data.some((notification) => !notification.read_at);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <LiveRefresh events={["notification.created"]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{copy.notifications.title}</h1>
        <MarkAllReadButton disabled={!hasUnread && !cursor} />
      </div>
      {page.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.notifications.empty}</p>
      ) : (
        <NotificationList items={page.data} />
      )}
      {page.meta.next_cursor ? (
        <Link
          href={`/notifications?cursor=${encodeURIComponent(page.meta.next_cursor)}`}
          className={buttonVariants({ variant: "outline", size: "sm", className: "self-center" })}
        >
          {copy.notifications.loadMore}
        </Link>
      ) : null}
    </div>
  );
}

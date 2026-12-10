import type { Metadata } from "next";
import { NotificationCenter } from "@/components/notifications/notification-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadNotifications, loadUnreadNotificationCount } from "@/lib/api/chat";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.notifications.title,
  robots: { index: false, follow: false },
};

export default async function NotificationsPage() {
  const [page, unread] = await Promise.all([loadNotifications(null), loadUnreadNotificationCount()]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <LiveRefresh events={["notification.created"]} />
      <NotificationCenter
        title={copy.notifications.title}
        items={page.data}
        nextCursor={page.meta.next_cursor}
        unread={unread}
      />
    </div>
  );
}

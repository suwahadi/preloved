import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/account/account-nav";
import { NotificationPreferencesForm } from "@/components/account/notification-preferences-form";
import { Card, CardContent } from "@/components/ui/card";
import { loadProfile } from "@/lib/api/account";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.account.notificationsTitle,
  robots: { index: false, follow: false },
};

export default async function NotificationPreferencesPage() {
  const profile = await loadProfile();
  if (!profile) redirect("/login?next=/account/notifications");
  return (
    <AccountShell active="/account/notifications" title={copy.account.notificationsTitle}>
      <Card>
        <CardContent>
          <NotificationPreferencesForm initial={profile.notification_preferences} />
        </CardContent>
      </Card>
    </AccountShell>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/account/account-nav";
import { EmailChangeForm } from "@/components/account/email-change-form";
import { PasswordForm } from "@/components/account/password-form";
import { SessionsList } from "@/components/account/sessions-list";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { loadProfile, loadSessions } from "@/lib/api/account";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.account.securityTitle,
  robots: { index: false, follow: false },
};

export default async function SecurityPage() {
  const [profile, sessions] = await Promise.all([loadProfile(), loadSessions()]);
  if (!profile) redirect("/login?next=/account/security");
  return (
    <AccountShell active="/account/security" title={copy.account.securityTitle}>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">
            {profile.has_password ? copy.account.passwordTitle : copy.account.setPasswordTitle}
          </h2>
        </CardHeader>
        <CardContent>
          <PasswordForm hasPassword={profile.has_password} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{copy.account.emailTitle}</h2>
        </CardHeader>
        <CardContent>
          <EmailChangeForm currentEmail={profile.email} hasPassword={profile.has_password} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{copy.account.sessionsTitle}</h2>
        </CardHeader>
        <CardContent>
          <SessionsList initial={sessions} />
        </CardContent>
      </Card>
    </AccountShell>
  );
}

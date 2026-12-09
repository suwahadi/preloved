import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/account/account-nav";
import { AvatarUploader } from "@/components/account/avatar-uploader";
import { ProfileForm } from "@/components/account/profile-form";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { loadProfile } from "@/lib/api/account";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.profile.title,
  robots: { index: false, follow: false },
};

export default async function ProfilePage() {
  const [profile, me] = await Promise.all([loadProfile(), getCurrentUser()]);
  if (!profile) redirect("/login?next=/account/profile");
  return (
    <AccountShell active="/account/profile" title={copy.profile.title}>
      {me && !me.flags.seller_ready ? (
        <Alert variant="info">
          {copy.profile.sellerChecklist}{" "}
          <Link href="/account/addresses" className="font-medium underline">
            {copy.nav.addresses}
          </Link>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{copy.profile.avatarTitle}</h2>
        </CardHeader>
        <CardContent>
          <AvatarUploader name={profile.name} initialUrl={profile.avatar_url} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{copy.profile.infoTitle}</h2>
            {profile.username ? (
              <Link href={`/sellers/${profile.username}`} className="text-sm text-primary hover:underline">
                {copy.profile.viewShop}
              </Link>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          <ProfileForm
            initial={{
              name: profile.name,
              username: profile.username,
              phone: profile.phone,
              bio: profile.bio,
            }}
          />
        </CardContent>
      </Card>
    </AccountShell>
  );
}

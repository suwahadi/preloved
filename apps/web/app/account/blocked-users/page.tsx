import { formatDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/account-nav";
import { Avatar } from "@/components/catalog/avatar";
import { BlockButton } from "@/components/moderation/block-button";
import { EmptyNote } from "@/components/ui/empty-note";
import { loadBlockedUsers } from "@/lib/api/chat";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.blocks.title,
  robots: { index: false, follow: false },
};

export default async function BlockedUsersPage() {
  const users = await loadBlockedUsers();
  return (
    <AccountShell active="/account/blocked-users" title={copy.blocks.title}>
      <p className="text-sm text-muted-foreground">{copy.blocks.body}</p>
      {users.length === 0 ? (
        <EmptyNote>{copy.blocks.empty}</EmptyNote>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={user.name} url={user.avatar_url} size={40} />
              <div className="min-w-0 flex-1">
                {user.username ? (
                  <Link href={`/sellers/${user.username}`} className="text-sm font-medium hover:underline">
                    {user.name}
                  </Link>
                ) : (
                  <p className="text-sm font-medium">{user.name}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {copy.blocks.blockedAt(formatDateTimeWib(user.blocked_at))}
                </p>
              </div>
              <BlockButton userId={user.id} initialBlocked size="sm" />
            </li>
          ))}
        </ul>
      )}
    </AccountShell>
  );
}

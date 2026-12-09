import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { TokenAction } from "@/components/auth/token-action";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.account.emailChangeConfirmTitle,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function EmailChangeConfirmPage({ searchParams }: { searchParams: SearchParams }) {
  const token = firstParam((await searchParams).token);
  return (
    <AuthCard title={copy.account.emailChangeConfirmTitle}>
      <TokenAction
        kind="email-change-confirm"
        token={token}
        pendingText={copy.common.loading}
        successText={copy.account.emailChangeConfirmDone}
      />
    </AuthCard>
  );
}

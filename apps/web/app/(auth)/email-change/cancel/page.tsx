import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { TokenAction } from "@/components/auth/token-action";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.account.emailChangeCancelTitle,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function EmailChangeCancelPage({ searchParams }: { searchParams: SearchParams }) {
  const token = firstParam((await searchParams).token);
  return (
    <AuthCard title={copy.account.emailChangeCancelTitle}>
      <TokenAction
        kind="email-change-cancel"
        token={token}
        pendingText={copy.common.loading}
        successText={copy.account.emailChangeCancelDone}
        confirmText={copy.account.emailChangeCancelBody}
        confirmLabel={copy.account.emailChangeCancelSubmit}
        successHref="/login"
        successLabel={copy.auth.goToLogin}
      />
    </AuthCard>
  );
}

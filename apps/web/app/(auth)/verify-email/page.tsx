import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { TokenAction } from "@/components/auth/token-action";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.auth.verifyTitle,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  const token = firstParam((await searchParams).token);
  return (
    <AuthCard title={copy.auth.verifyTitle}>
      <TokenAction
        kind="verify-email"
        token={token}
        pendingText={copy.auth.verifying}
        successText={copy.auth.verifyDone}
      />
    </AuthCard>
  );
}

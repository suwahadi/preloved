import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Alert } from "@/components/ui/alert";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.auth.resetTitle,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const token = firstParam((await searchParams).token);
  return (
    <AuthCard title={copy.auth.resetTitle} backHref="/login">
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert variant="error">{copy.auth.verifyMissingToken}</Alert>
      )}
    </AuthCard>
  );
}

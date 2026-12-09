import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { GoogleComplete } from "@/components/auth/google-complete";
import { copy } from "@/lib/copy";
import { safeNextPath } from "@/lib/navigation";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.auth.googleCompleteTitle,
  robots: { index: false, follow: false },
};

export default async function GoogleCompletePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return (
    <AuthCard title={copy.auth.googleCompleteTitle}>
      <GoogleComplete
        next={safeNextPath(firstParam(params.next))}
        error={firstParam(params.error)}
        isNew={firstParam(params.new) === "1"}
      />
    </AuthCard>
  );
}

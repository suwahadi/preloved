import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { safeNextPath } from "@/lib/navigation";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: copy.common.login, robots: { index: false, follow: true } };

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNextPath(firstParam((await searchParams).next));
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthCard
      title={copy.auth.loginTitle}
      description={
        <>
          {copy.auth.loginSubtitle}{" "}
          <Link href={`/register?next=${encodeURIComponent(next)}`} className="text-primary hover:underline">
            {copy.common.register}
          </Link>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthCard>
  );
}

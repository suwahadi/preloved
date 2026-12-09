import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { safeNextPath } from "@/lib/navigation";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: copy.common.register, robots: { index: false, follow: true } };

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNextPath(firstParam((await searchParams).next));
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthCard
      title={copy.auth.registerTitle}
      description={
        <>
          {copy.auth.registerSubtitle}{" "}
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-primary hover:underline">
            {copy.common.login}
          </Link>
        </>
      }
    >
      <RegisterForm next={next} />
    </AuthCard>
  );
}

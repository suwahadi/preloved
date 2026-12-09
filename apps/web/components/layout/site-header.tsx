import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { LogoutButton } from "./logout-button";

export function SiteHeader({ me }: { me: CurrentUser | null }) {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" className="text-base font-semibold text-primary">
          {copy.common.appName}
        </Link>
        <nav aria-label="Navigasi utama" className="flex items-center gap-2">
          {me ? (
            <>
              <Link href="/account/security" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {copy.common.account}
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {copy.common.login}
              </Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>
                {copy.common.register}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

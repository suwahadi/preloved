"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { useReturnPath } from "@/lib/hooks/use-return-path";
import { loginHref, registerHref } from "@/lib/navigation";

export function GuestAuthLinks() {
  const returnPath = useReturnPath();
  return (
    <>
      <Link
        href={loginHref(returnPath)}
        className={buttonVariants({ variant: "ghost", className: "h-9 rounded-full px-4" })}
      >
        {copy.common.login}
      </Link>
      <Link
        href={registerHref(returnPath)}
        className={buttonVariants({ className: "h-9 rounded-full px-4" })}
      >
        {copy.common.register}
      </Link>
    </>
  );
}

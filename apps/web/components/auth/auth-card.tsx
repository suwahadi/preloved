import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { copy } from "@/lib/copy";

export function AuthCard({
  title,
  description,
  backHref = "/",
  children,
}: {
  title: string;
  description?: ReactNode;
  backHref?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-focus-page=""
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white sm:min-h-0 sm:bg-transparent sm:px-4 sm:py-10"
    >
      <header className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-border bg-white/95 px-2 backdrop-blur sm:hidden">
        <Link
          href={backHref}
          aria-label={copy.common.back}
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
        <h1 className="min-w-0 truncate text-lg font-semibold">{title}</h1>
      </header>
      <div className="flex flex-col gap-5 px-4 py-6 sm:rounded-xl sm:border sm:border-border sm:bg-white sm:p-6 sm:shadow-sm">
        <h1 className="-mb-3 hidden text-xl font-semibold sm:block">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}

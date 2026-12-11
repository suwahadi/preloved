import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export function FocusPage({
  title,
  backHref,
  bar,
  children,
  className,
}: {
  title?: string;
  backHref?: string;
  bar?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-focus-page=""
      className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col sm:min-h-0 sm:py-6 print:max-w-none print:py-0"
    >
      {title ? (
        <header className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-border bg-background/95 px-2 backdrop-blur sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-4 sm:pb-4 sm:backdrop-blur-none print:hidden">
          {backHref ? (
            <Link
              href={backHref}
              aria-label={copy.common.back}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted sm:-ml-2"
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
            </Link>
          ) : null}
          <h1 className={cn("min-w-0 truncate text-lg font-semibold", !backHref && "px-2 sm:px-0")}>
            {title}
          </h1>
        </header>
      ) : null}
      <div className={cn("flex flex-1 flex-col gap-3 px-4 py-4 sm:flex-none sm:py-0 print:p-0", className)}>
        {children}
      </div>
      {bar ? (
        <div
          data-focus-bar=""
          className="sticky bottom-0 z-20 border-t border-border bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:mx-4 sm:mt-3 sm:rounded-lg sm:border sm:pb-3 sm:shadow-sm print:hidden"
        >
          {bar}
        </div>
      ) : null}
    </div>
  );
}

export function FocusSection({
  title,
  action,
  children,
  className,
  labelId,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  labelId?: string;
}) {
  return (
    <section
      aria-labelledby={title ? labelId : undefined}
      className={cn("rounded-lg border border-border bg-background p-4", className)}
    >
      {title ? (
        <div className="mb-3 flex min-h-6 items-center justify-between gap-2">
          <h2 id={labelId} className="text-sm font-semibold">
            {title}
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function PriceLine({ price, comparePrice }: { price: string; comparePrice: string | null }) {
  return (
    <p data-order-prices="" className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-semibold">{price}</span>
      {comparePrice ? <s className="text-xs text-muted-foreground">{comparePrice}</s> : null}
    </p>
  );
}

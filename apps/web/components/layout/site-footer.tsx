import Link from "next/link";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export function SiteFooter({ mobileNavSpace }: { mobileNavSpace: boolean }) {
  return (
    <footer className="mt-16 border-t border-border bg-muted print:hidden">
      <div
        className={cn(
          "mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between",
          mobileNavSpace && "pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-8",
        )}
      >
        <p>
          © {new Date().getFullYear()} {copy.common.appName}
        </p>
        <nav aria-label="Tautan legal" className="-my-2 flex flex-wrap gap-x-4">
          <Link href="/terms" className="py-2 hover:text-foreground">
            {copy.nav.terms}
          </Link>
          <Link href="/privacy" className="py-2 hover:text-foreground">
            {copy.nav.privacy}
          </Link>
          <Link href="/prohibited-items" className="py-2 hover:text-foreground">
            {copy.nav.prohibitedItems}
          </Link>
        </nav>
      </div>
    </footer>
  );
}

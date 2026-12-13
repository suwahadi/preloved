import Link from "next/link";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export function SiteFooter({ mobileNavSpace }: { mobileNavSpace: boolean }) {
  return (
    <footer data-site-chrome="" className="mt-16 border-t border-border bg-muted print:hidden">
      <div
        className={cn(
          "mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 py-8 text-center text-[0.7875rem] text-muted-foreground sm:flex-row sm:justify-between sm:gap-3 sm:text-left sm:text-sm",
          mobileNavSpace && "pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-8",
        )}
      >
        <p>
          © {new Date().getFullYear()} {copy.common.appName}
        </p>
        <nav aria-label="Tautan legal" className="-my-2 flex flex-wrap justify-center gap-x-4 sm:justify-end">
          <Link href="/terms" className="py-2 hover:text-foreground">
            <span className="sm:hidden">{copy.nav.termsShort}</span>
            <span className="hidden sm:inline">{copy.nav.terms}</span>
          </Link>
          <Link href="/privacy" className="py-2 hover:text-foreground">
            <span className="sm:hidden">{copy.nav.privacyShort}</span>
            <span className="hidden sm:inline">{copy.nav.privacy}</span>
          </Link>
          <Link href="/prohibited-items" className="py-2 hover:text-foreground">
            {copy.nav.prohibitedItems}
          </Link>
        </nav>
      </div>
    </footer>
  );
}

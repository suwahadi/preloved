import Link from "next/link";
import { copy } from "@/lib/copy";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-muted print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {copy.common.appName}
        </p>
        <nav aria-label="Tautan legal" className="flex flex-wrap gap-4">
          <Link href="/terms" className="hover:text-foreground">
            {copy.nav.terms}
          </Link>
          <Link href="/privacy" className="hover:text-foreground">
            {copy.nav.privacy}
          </Link>
          <Link href="/prohibited-items" className="hover:text-foreground">
            {copy.nav.prohibitedItems}
          </Link>
        </nav>
      </div>
    </footer>
  );
}

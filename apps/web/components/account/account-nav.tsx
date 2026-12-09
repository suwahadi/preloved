import Link from "next/link";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const links = [
  { href: "/account/security", label: copy.nav.security },
  { href: "/account/notifications", label: copy.nav.notifications },
] as const;

export function AccountNav({ active }: { active: (typeof links)[number]["href"] }) {
  return (
    <nav
      aria-label="Menu akun"
      className="flex gap-2 overflow-x-auto border-b border-border pb-2 sm:flex-col sm:border-0"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.href === active ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-muted",
            link.href === active && "bg-muted font-medium",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function AccountShell({
  active,
  title,
  children,
}: {
  active: (typeof links)[number]["href"];
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:grid-cols-[200px_1fr]">
      <AccountNav active={active} />
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

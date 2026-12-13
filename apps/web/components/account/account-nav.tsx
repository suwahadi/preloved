import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { copy } from "@/lib/copy";
import { memberBackHref } from "@/lib/member-back";
import { MemberNavigation, type MemberPath } from "./member-nav";

export function ShellFrame({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      {nav}
      <div className="flex w-full min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}

type ShellProps = {
  active?: MemberPath;
  title: string;
  back?: string;
  actions?: ReactNode;
  children: ReactNode;
};

function Shell({ active, title, back, actions, children }: ShellProps) {
  return (
    <ShellFrame nav={<MemberNavigation active={active} />}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href={back ?? memberBackHref(active)}
            aria-label={copy.common.back}
            className="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted lg:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </Link>
          <h1 className="min-w-0 text-2xl font-semibold">{title}</h1>
        </div>
        {actions}
      </div>
      {children}
    </ShellFrame>
  );
}

export function AccountShell({ active, title, back, children }: Omit<ShellProps, "actions">) {
  return (
    <Shell active={active} title={title} back={back}>
      {children}
    </Shell>
  );
}

export function DashboardShell(props: ShellProps) {
  return <Shell {...props} />;
}

import type { ReactNode } from "react";
import { MemberNavigation, type MemberPath } from "./member-nav";

export function ShellFrame({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[220px_1fr] lg:gap-8 lg:py-8">
      {nav}
      <div className="flex w-full min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}

function Shell({
  active,
  title,
  actions,
  children,
}: {
  active?: MemberPath;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ShellFrame nav={<MemberNavigation active={active} />}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {actions}
      </div>
      {children}
    </ShellFrame>
  );
}

export function AccountShell({
  active,
  title,
  children,
}: {
  active?: MemberPath;
  title: string;
  children: ReactNode;
}) {
  return (
    <Shell active={active} title={title}>
      {children}
    </Shell>
  );
}

export function DashboardShell({
  active,
  title,
  actions,
  children,
}: {
  active?: MemberPath;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Shell active={active} title={title} actions={actions}>
      {children}
    </Shell>
  );
}

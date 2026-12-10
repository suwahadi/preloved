import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MemberNavigation, type MemberPath } from "./member-nav";

export function ShellFrame({ nav, children, wide }: { nav: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[220px_1fr] lg:gap-8 lg:py-8">
      {nav}
      <div className={cn("flex w-full min-w-0 flex-col gap-6", !wide && "max-w-3xl")}>{children}</div>
    </div>
  );
}

function Shell({
  active,
  title,
  actions,
  children,
  wide,
}: {
  active?: MemberPath;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <ShellFrame nav={<MemberNavigation active={active} />} wide={wide}>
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
  wide,
}: {
  active: MemberPath;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Shell active={active} title={title} wide={wide}>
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
    <Shell active={active} title={title} actions={actions} wide>
      {children}
    </Shell>
  );
}

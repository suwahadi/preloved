"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { accountLinks, activeLink, dashboardLinks, ShellFrame, SideNav } from "./account-nav";

const areas = {
  account: { label: "Menu akun", links: accountLinks },
  dashboard: { label: "Menu penjual", links: dashboardLinks },
} as const;

export function ShellLoading({
  area,
  children,
  wide,
}: {
  area: keyof typeof areas;
  children: ReactNode;
  wide?: boolean;
}) {
  const pathname = usePathname();
  const { label, links } = areas[area];
  return (
    <ShellFrame
      nav={<SideNav label={label} links={links} active={activeLink(links, pathname)} />}
      wide={wide}
    >
      <SkeletonRegion className="flex flex-col gap-6">
        <Skeleton className="h-8 w-48" />
        {children}
      </SkeletonRegion>
    </ShellFrame>
  );
}

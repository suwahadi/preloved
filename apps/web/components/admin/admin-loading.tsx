"use client";

import { usePathname } from "next/navigation";
import { TableSkeleton } from "@/components/skeletons/lists";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { AdminNavigation, adminPathFor } from "./admin-nav";

export function AdminLoading() {
  const pathname = usePathname();
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8 lg:py-8">
      <AdminNavigation active={adminPathFor(pathname)} />
      <SkeletonRegion className="flex min-w-0 flex-col gap-6">
        <Skeleton className="h-8 w-56" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
        </div>
        <TableSkeleton />
      </SkeletonRegion>
    </div>
  );
}

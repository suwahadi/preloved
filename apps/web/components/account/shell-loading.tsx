import type { ReactNode } from "react";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { ShellFrame } from "./account-nav";
import { MemberNavigation } from "./member-nav";

export function ShellLoading({ children }: { children: ReactNode }) {
  return (
    <ShellFrame nav={<MemberNavigation />}>
      <SkeletonRegion className="flex flex-col gap-6">
        <Skeleton className="h-8 w-48" />
        {children}
      </SkeletonRegion>
    </ShellFrame>
  );
}

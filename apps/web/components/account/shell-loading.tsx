import type { ReactNode } from "react";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { ShellFrame } from "./account-nav";
import { MemberNavigation } from "./member-nav";

export function ShellLoading({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <ShellFrame nav={<MemberNavigation />} wide={wide}>
      <SkeletonRegion className="flex flex-col gap-6">
        <Skeleton className="h-8 w-48" />
        {children}
      </SkeletonRegion>
    </ShellFrame>
  );
}

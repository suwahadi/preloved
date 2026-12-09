import { ShellLoading } from "@/components/account/shell-loading";
import { ListRowsSkeleton } from "@/components/skeletons/lists";

export default function Loading() {
  return (
    <ShellLoading area="dashboard" wide>
      <ListRowsSkeleton />
    </ShellLoading>
  );
}

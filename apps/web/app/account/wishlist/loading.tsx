import { ShellLoading } from "@/components/account/shell-loading";
import { ProductGridItemsSkeleton } from "@/components/skeletons/catalog";

export default function Loading() {
  return (
    <ShellLoading wide>
      <ProductGridItemsSkeleton count={8} />
    </ShellLoading>
  );
}

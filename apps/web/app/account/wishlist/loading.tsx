import { ShellLoading } from "@/components/account/shell-loading";
import { ProductGridItemsSkeleton } from "@/components/skeletons/catalog";

export default function Loading() {
  return (
    <ShellLoading area="account" wide>
      <ProductGridItemsSkeleton count={8} />
    </ShellLoading>
  );
}

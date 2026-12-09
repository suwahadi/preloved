import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/account-nav";
import { AddressManager } from "@/components/account/address-manager";
import { buttonVariants } from "@/components/ui/button";
import { loadAddresses, loadProvinces } from "@/lib/api/account";
import { copy } from "@/lib/copy";
import { safeNextPath } from "@/lib/navigation";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.addresses.title,
  robots: { index: false, follow: false },
};

export default async function AddressesPage({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNextPath(firstParam((await searchParams).next), "");
  const [addresses, provinces] = await Promise.all([loadAddresses(), loadProvinces()]);
  return (
    <AccountShell active="/account/addresses" title={copy.addresses.title}>
      {next.startsWith("/checkout") && addresses.length > 0 ? (
        <Link
          href={next}
          className={buttonVariants({ variant: "outline", size: "sm", className: "self-start" })}
        >
          {copy.addresses.backToCheckout}
        </Link>
      ) : null}
      <AddressManager addresses={addresses} provinces={provinces} />
    </AccountShell>
  );
}

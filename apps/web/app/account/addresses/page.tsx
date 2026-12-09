import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { AddressManager } from "@/components/account/address-manager";
import { loadAddresses, loadProvinces } from "@/lib/api/account";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.addresses.title,
  robots: { index: false, follow: false },
};

export default async function AddressesPage() {
  const [addresses, provinces] = await Promise.all([loadAddresses(), loadProvinces()]);
  return (
    <AccountShell active="/account/addresses" title={copy.addresses.title}>
      <AddressManager addresses={addresses} provinces={provinces} />
    </AccountShell>
  );
}

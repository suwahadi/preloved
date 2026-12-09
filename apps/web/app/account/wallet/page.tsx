import { walletBuckets } from "@preloved/shared";
import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { LedgerList } from "@/components/finance/ledger-list";
import { WalletSummary } from "@/components/finance/wallet-summary";
import { loadLedger, loadWallet } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.wallet.title,
  robots: { index: false, follow: false },
};

export default async function WalletPage({ searchParams }: { searchParams: SearchParams }) {
  const requested = firstParam((await searchParams).bucket);
  const bucket = walletBuckets.find((value) => value === requested) ?? null;
  const [wallet, ledger] = await Promise.all([loadWallet(), loadLedger(bucket)]);
  return (
    <AccountShell active="/account/wallet" title={copy.wallet.title}>
      <WalletSummary wallet={wallet} />
      <LedgerList key={bucket ?? "all"} initial={ledger} bucket={bucket} />
    </AccountShell>
  );
}

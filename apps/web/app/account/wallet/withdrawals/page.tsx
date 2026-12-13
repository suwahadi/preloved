import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { Pagination } from "@/components/catalog/pagination";
import { WithdrawalForm } from "@/components/finance/withdrawal-form";
import { WithdrawalList } from "@/components/finance/withdrawal-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadBankAccounts, loadWallet, loadWithdrawals } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { pageParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.withdrawals.title,
  robots: { index: false, follow: false },
};

export default async function WithdrawalsPage({ searchParams }: { searchParams: SearchParams }) {
  const page = pageParam((await searchParams).page);
  const [wallet, accounts, withdrawals] = await Promise.all([
    loadWallet(),
    loadBankAccounts(),
    loadWithdrawals(page),
  ]);
  return (
    <AccountShell active="/account/wallet" title={copy.withdrawals.title} back="/account/wallet">
      <LiveRefresh events={["notification.created"]} />
      <WithdrawalForm wallet={wallet} accounts={accounts} />
      <WithdrawalList withdrawals={withdrawals.data} />
      <Pagination
        path="/account/wallet/withdrawals"
        query={{}}
        page={withdrawals.meta.page}
        totalPages={withdrawals.meta.total_pages}
      />
    </AccountShell>
  );
}

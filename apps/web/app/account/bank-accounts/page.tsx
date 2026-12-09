import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { BankAccountManager } from "@/components/finance/bank-account-manager";
import { loadBankAccounts } from "@/lib/api/finance";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.bankAccounts.title,
  robots: { index: false, follow: false },
};

export default async function BankAccountsPage() {
  const accounts = await loadBankAccounts();
  return (
    <AccountShell active="/account/bank-accounts" title={copy.bankAccounts.title}>
      <BankAccountManager accounts={accounts} />
    </AccountShell>
  );
}

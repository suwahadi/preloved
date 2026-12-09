import { formatRupiah } from "@preloved/shared";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Wallet } from "@/lib/api/finance";
import { copy } from "@/lib/copy";

function Balance({ label, amount, hint }: { label: string; amount: number; hint?: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold">{formatRupiah(amount)}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function WalletSummary({ wallet }: { wallet: Wallet }) {
  const { rules } = wallet;
  return (
    <section className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Balance label={copy.wallet.available} amount={wallet.available} />
        <Balance label={copy.wallet.pending} amount={wallet.pending} hint={copy.wallet.pendingHint} />
        <Balance label={copy.wallet.locked} amount={wallet.locked} />
      </div>
      <p className="text-sm text-muted-foreground">
        {copy.wallet.rules(formatRupiah(rules.min_withdrawal), formatRupiah(rules.admin_fee))}
        {rules.max_daily !== null
          ? ` ${copy.wallet.dailyLimit(formatRupiah(rules.max_daily), formatRupiah(rules.withdrawn_today))}`
          : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/account/wallet/withdrawals" className={buttonVariants()}>
          {copy.wallet.withdraw}
        </Link>
        <Link href="/account/bank-accounts" className={buttonVariants({ variant: "outline" })}>
          {copy.nav.bankAccounts}
        </Link>
      </div>
    </section>
  );
}

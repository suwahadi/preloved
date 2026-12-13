import { formatRupiah } from "@preloved/shared";
import { ChevronRight, History, Landmark, TrendingUp, Zap } from "lucide-react";
import Link from "next/link";
import { MenuGroup, MenuLink } from "@/components/account/menu-list";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Wallet } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { PendingInfo } from "./pending-info";

const text = copy.wallet;

export function WalletSummary({ wallet }: { wallet: Wallet }) {
  const { rules } = wallet;
  const canWithdraw = wallet.available >= rules.min_withdrawal && !rules.has_active_withdrawal;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
      <section
        aria-label={text.title}
        className="flex flex-col gap-5 rounded-xl border border-border bg-background p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {text.pending}
            <PendingInfo />
          </span>
          <span data-wallet-pending="" className="font-semibold tabular-nums">
            {formatRupiah(wallet.pending)}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <p data-wallet-available="" className="text-3xl font-bold tracking-tight tabular-nums">
            {formatRupiah(wallet.available)}
          </p>
          <p className="text-sm text-muted-foreground">{text.availableLabel}</p>
          {wallet.locked > 0 ? (
            <p className="text-xs text-muted-foreground">{text.lockedNote(formatRupiah(wallet.locked))}</p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          {canWithdraw ? (
            <Link
              href="/account/wallet/withdrawals"
              className={buttonVariants({ size: "lg", className: "w-full" })}
            >
              {text.withdraw}
            </Link>
          ) : (
            <Button size="lg" className="w-full" disabled>
              {text.withdraw}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            {text.rules(formatRupiah(rules.min_withdrawal), formatRupiah(rules.admin_fee))}
            {rules.max_daily !== null
              ? ` ${text.dailyLimit(formatRupiah(rules.max_daily), formatRupiah(rules.withdrawn_today))}`
              : null}
          </p>
        </div>
      </section>
      <div className="flex flex-col gap-4">
        <Link
          href="/dashboard/products/new"
          className="flex items-center gap-3 rounded-xl border border-border bg-background p-4 transition-colors hover:bg-muted"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
            <Zap aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">{text.tipTitle}</span>
            <span className="text-xs leading-relaxed text-muted-foreground">{text.tipBody}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <TrendingUp aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm text-muted-foreground">{text.earnings}</span>
            <span className="text-xs text-muted-foreground">{text.salesCount(wallet.completed_sales)}</span>
          </span>
          <span data-wallet-earnings="" className="shrink-0 text-base font-semibold tabular-nums">
            {formatRupiah(wallet.total_earnings)}
          </span>
        </div>
        <MenuGroup label={text.title}>
          <MenuLink href="/account/wallet/withdrawals" icon={History} label={text.withdrawalHistory} />
          <MenuLink href="/account/bank-accounts" icon={Landmark} label={copy.nav.bankAccounts} />
        </MenuGroup>
      </div>
    </div>
  );
}

import { formatDateTimeWib, formatRupiah, withdrawalStatusLabels } from "@preloved/shared";
import { EmptyNote } from "@/components/ui/empty-note";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Withdrawal } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { withdrawalTone } from "@/lib/status-tones";

export function WithdrawalList({ withdrawals }: { withdrawals: Withdrawal[] }) {
  if (withdrawals.length === 0) {
    return <EmptyNote>{copy.withdrawals.empty}</EmptyNote>;
  }
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {withdrawals.map((withdrawal) => (
        <li key={withdrawal.id} className="flex flex-col gap-1 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{formatRupiah(withdrawal.amount)}</span>
            <StatusBadge tone={withdrawalTone[withdrawal.status]}>
              {withdrawalStatusLabels[withdrawal.status]}
            </StatusBadge>
          </div>
          <p className="text-muted-foreground">
            {withdrawal.bank_account.bank_name} ••{withdrawal.bank_account.account_number_last4} ·{" "}
            {withdrawal.bank_account.account_holder_name}
          </p>
          <p className="text-muted-foreground">
            {copy.withdrawals.fee} {formatRupiah(withdrawal.admin_fee)} · {copy.withdrawals.net}{" "}
            {formatRupiah(withdrawal.net_amount)} · {formatDateTimeWib(withdrawal.created_at)}
          </p>
          {withdrawal.rejection_reason ? (
            <p className="text-destructive">{copy.withdrawals.rejected(withdrawal.rejection_reason)}</p>
          ) : null}
          {withdrawal.proof_url ? (
            <a href={withdrawal.proof_url} target="_blank" rel="noopener" className="self-start underline">
              {copy.withdrawals.proof}
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

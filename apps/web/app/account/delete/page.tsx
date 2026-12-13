import { formatRupiah } from "@preloved/shared";
import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { loadDeletionCheck } from "@/lib/api/finance";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.deleteAccount.title,
  robots: { index: false, follow: false },
};

export default async function DeleteAccountPage() {
  const check = await loadDeletionCheck();
  const { blockers } = check;
  return (
    <AccountShell active="/account/delete" title={copy.deleteAccount.title}>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 text-sm">
            <p>{copy.deleteAccount.intro}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              {copy.deleteAccount.effects.map((effect) => (
                <li key={effect}>{effect}</li>
              ))}
            </ul>
            <p className="font-medium text-destructive">{copy.deleteAccount.irreversible}</p>
          </div>
          {check.allowed ? (
            <DeleteAccountForm requiresPassword={check.requires_password} />
          ) : (
            <Alert variant="warning">
              <p className="font-medium">{copy.deleteAccount.blocked}</p>
              <ul className="mt-1 list-disc pl-5">
                {blockers.active_orders > 0 ? (
                  <li>{copy.deleteAccount.activeOrders(blockers.active_orders)}</li>
                ) : null}
                {blockers.active_withdrawals > 0 ? (
                  <li>{copy.deleteAccount.activeWithdrawals(blockers.active_withdrawals)}</li>
                ) : null}
                {blockers.wallet_balance > 0 ? (
                  <li>{copy.deleteAccount.balance(formatRupiah(blockers.wallet_balance))}</li>
                ) : null}
              </ul>
            </Alert>
          )}
        </CardContent>
      </Card>
    </AccountShell>
  );
}

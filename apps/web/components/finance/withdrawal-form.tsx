"use client";

import { formatDateTimeWib, formatRupiah } from "@preloved/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { NumberField } from "@/components/ui/number-field";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { BankAccount, Wallet } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

function accountLabel(account: BankAccount): string {
  const base = `${account.bank_name} ••${account.account_number_last4} · ${account.account_holder_name}`;
  return account.usable
    ? base
    : `${base} (${copy.withdrawals.cooldown(formatDateTimeWib(account.usable_after))})`;
}

export function WithdrawalForm({ wallet, accounts }: { wallet: Wallet; accounts: BankAccount[] }) {
  const router = useRouter();
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [accountId, setAccountId] = useState(
    () =>
      accounts.find((account) => account.is_default && account.usable)?.id ??
      accounts.find((a) => a.usable)?.id ??
      "",
  );
  const [amount, setAmount] = useState("");
  const confirm = useConfirm();
  const submit = useAction(
    async () =>
      unwrap(
        api.wallet.withdrawals.$post({
          json: { bank_account_id: accountId, amount: Number(amount) },
          header: { "idempotency-key": idempotencyKey },
        }),
      ),
    { successToast: copy.withdrawals.sent, errorToast: "unlessFieldErrors" },
  );

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="warning">{copy.withdrawals.noBankAccount}</Alert>
        <Link
          href="/account/bank-accounts"
          className={buttonVariants({ className: "w-full sm:w-auto sm:self-start" })}
        >
          {copy.withdrawals.addBankAccount}
        </Link>
      </div>
    );
  }
  if (wallet.rules.has_active_withdrawal) {
    return <Alert variant="info">{copy.withdrawals.activeExists}</Alert>;
  }

  const numeric = Number(amount);
  const net =
    Number.isInteger(numeric) && numeric > wallet.rules.admin_fee ? numeric - wallet.rules.admin_fee : 0;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const account = accounts.find((item) => item.id === accountId);
    const confirmed = await confirm({
      title: copy.withdrawals.confirmTitle,
      description: copy.withdrawals.confirmBody,
      confirmLabel: copy.withdrawals.submit,
      tone: "primary",
      details: [
        { label: copy.withdrawals.amount, value: formatRupiah(numeric) },
        { label: copy.withdrawals.fee, value: formatRupiah(wallet.rules.admin_fee) },
        { label: copy.withdrawals.net, value: formatRupiah(net) },
        ...(account ? [{ label: copy.withdrawals.bankAccount, value: accountLabel(account) }] : []),
      ],
    });
    if (!confirmed) return;
    if (await submit.run()) {
      setAmount("");
      setIdempotencyKey(crypto.randomUUID());
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-border p-4" noValidate>
      <h2 className="text-lg font-semibold">{copy.withdrawals.requestTitle}</h2>
      <p className="text-sm text-muted-foreground">
        {copy.wallet.available}:{" "}
        <span className="font-semibold text-foreground">{formatRupiah(wallet.available)}</span>
      </p>
      <SelectField
        id="bank_account_id"
        label={copy.withdrawals.bankAccount}
        value={accountId}
        onChange={(event) => setAccountId(event.target.value)}
        options={accounts.map((account) => ({ value: account.id, label: accountLabel(account) }))}
        error={submit.fieldErrors.bank_account_id}
        required
      />
      <NumberField
        id="amount"
        label={copy.withdrawals.amount}
        prefix={copy.listingForm.rupiahPrefix}
        value={amount}
        onChange={setAmount}
        error={submit.fieldErrors.amount}
        hint={copy.wallet.rules(
          formatRupiah(wallet.rules.min_withdrawal),
          formatRupiah(wallet.rules.admin_fee),
        )}
        required
      />
      {net > 0 ? <p className="text-sm">{copy.withdrawals.netPreview(formatRupiah(net))}</p> : null}
      <Button
        type="submit"
        className="w-full sm:w-auto sm:self-start"
        disabled={submit.pending || !accountId || !amount}
      >
        {copy.withdrawals.submit}
      </Button>
    </form>
  );
}

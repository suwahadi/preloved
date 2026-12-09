"use client";

import { formatDateTimeWib, formatRupiah } from "@preloved/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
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
  const [sent, setSent] = useState(false);
  const submit = useAction(async () =>
    unwrap(
      api.wallet.withdrawals.$post({
        json: { bank_account_id: accountId, amount: Number(amount) },
        header: { "idempotency-key": idempotencyKey },
      }),
    ),
  );

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="warning">{copy.withdrawals.noBankAccount}</Alert>
        <Link href="/account/bank-accounts" className={buttonVariants({ className: "self-start" })}>
          {copy.withdrawals.addBankAccount}
        </Link>
      </div>
    );
  }
  if (wallet.rules.has_active_withdrawal) {
    return sent ? (
      <Alert variant="success">{copy.withdrawals.sent}</Alert>
    ) : (
      <Alert variant="info">{copy.withdrawals.activeExists}</Alert>
    );
  }

  const numeric = Number(amount);
  const net =
    Number.isInteger(numeric) && numeric > wallet.rules.admin_fee ? numeric - wallet.rules.admin_fee : 0;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSent(false);
    if (await submit.run()) {
      setSent(true);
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
      <FormField
        id="amount"
        label={copy.withdrawals.amount}
        inputMode="numeric"
        value={amount}
        onChange={(event) => setAmount(event.target.value.replace(/[^0-9]/g, ""))}
        error={submit.fieldErrors.amount}
        hint={copy.wallet.rules(
          formatRupiah(wallet.rules.min_withdrawal),
          formatRupiah(wallet.rules.admin_fee),
        )}
        required
      />
      {net > 0 ? <p className="text-sm">{copy.withdrawals.netPreview(formatRupiah(net))}</p> : null}
      {submit.error && Object.keys(submit.fieldErrors).length === 0 ? (
        <Alert variant="error">{submit.error}</Alert>
      ) : null}
      {sent ? <Alert variant="success">{copy.withdrawals.sent}</Alert> : null}
      <Button type="submit" className="self-start" disabled={submit.pending || !accountId || !amount}>
        {copy.withdrawals.submit}
      </Button>
    </form>
  );
}

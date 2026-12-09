"use client";

import { formatDateTimeWib, payoutChannels } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { BankAccount } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

const channelOptions = payoutChannels.map((channel) => ({ value: channel.code, label: channel.name }));

type Draft = { bank_code: string; account_number: string; account_holder_name: string };

function AccountForm({
  editing,
  onDone,
  onCancel,
}: {
  editing: BankAccount | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    bank_code: editing?.bank_code ?? "",
    account_number: "",
    account_holder_name: editing?.account_holder_name ?? "",
  });
  const save = useAction(async () => {
    if (editing) {
      return unwrap(
        api.users.me["bank-accounts"][":id"].$patch({
          param: { id: editing.id },
          json: {
            ...(draft.bank_code !== editing.bank_code ? { bank_code: draft.bank_code } : {}),
            ...(draft.account_number ? { account_number: draft.account_number } : {}),
            ...(draft.account_holder_name !== editing.account_holder_name
              ? { account_holder_name: draft.account_holder_name }
              : {}),
          },
        }),
      );
    }
    return unwrap(api.users.me["bank-accounts"].$post({ json: draft }));
  });
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save.run()) onDone();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-border p-4" noValidate>
      <h2 className="font-semibold">{editing ? copy.bankAccounts.editTitle : copy.bankAccounts.add}</h2>
      <SelectField
        id="bank_code"
        label={copy.bankAccounts.bank}
        placeholder={copy.bankAccounts.chooseBank}
        options={channelOptions}
        value={draft.bank_code}
        onChange={(event) => set("bank_code", event.target.value)}
        error={save.fieldErrors.bank_code}
        required
      />
      <FormField
        id="account_number"
        label={copy.bankAccounts.accountNumber}
        inputMode="numeric"
        autoComplete="off"
        value={draft.account_number}
        onChange={(event) => set("account_number", event.target.value)}
        error={save.fieldErrors.account_number}
        {...(editing ? { hint: copy.bankAccounts.keepNumber } : {})}
        required={!editing}
      />
      <FormField
        id="account_holder_name"
        label={copy.bankAccounts.holder}
        value={draft.account_holder_name}
        onChange={(event) => set("account_holder_name", event.target.value)}
        error={save.fieldErrors.account_holder_name}
        hint={copy.bankAccounts.holderHint}
        required
      />
      {save.error && Object.keys(save.fieldErrors).length === 0 ? (
        <Alert variant="error">{save.error}</Alert>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={save.pending}>
          {save.pending ? copy.common.saving : copy.common.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {copy.common.cancel}
        </Button>
      </div>
    </form>
  );
}

export function BankAccountManager({ accounts }: { accounts: BankAccount[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<{ kind: "idle" } | { kind: "form"; editing: BankAccount | null }>({
    kind: "idle",
  });
  const remove = useAction(async (id: string) =>
    unwrap(api.users.me["bank-accounts"][":id"].$delete({ param: { id } })),
  );
  const makeDefault = useAction(async (id: string) =>
    unwrap(api.users.me["bank-accounts"][":id"].$patch({ param: { id }, json: { is_default: true } })),
  );

  function done() {
    setMode({ kind: "idle" });
    router.refresh();
  }

  async function onRemove(id: string) {
    if (!window.confirm(copy.bankAccounts.confirmRemove)) return;
    if (await remove.run(id)) router.refresh();
  }

  async function onDefault(id: string) {
    if (await makeDefault.run(id)) router.refresh();
  }

  const error = remove.error ?? makeDefault.error;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{copy.bankAccounts.body}</p>
      {accounts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.bankAccounts.empty}</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {accounts.map((account) => (
          <li key={account.id} className="flex flex-col gap-2 rounded-lg border border-border p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{account.bank_name}</span>
              <span className="font-mono">••{account.account_number_last4}</span>
              {account.is_default ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{copy.bankAccounts.default}</span>
              ) : null}
              {account.is_verified ? (
                <span className="rounded-full bg-success px-2 py-0.5 text-xs text-success-foreground">
                  {copy.bankAccounts.verified}
                </span>
              ) : null}
            </div>
            <p>{account.account_holder_name}</p>
            {!account.usable ? (
              <p className="text-muted-foreground">
                {copy.withdrawals.cooldown(formatDateTimeWib(account.usable_after))}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setMode({ kind: "form", editing: account })}>
                {copy.bankAccounts.edit}
              </Button>
              {!account.is_default ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={makeDefault.pending}
                  onClick={() => onDefault(account.id)}
                >
                  {copy.bankAccounts.makeDefault}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                disabled={remove.pending}
                onClick={() => onRemove(account.id)}
              >
                {copy.bankAccounts.remove}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {mode.kind === "form" ? (
        <AccountForm
          key={mode.editing?.id ?? "new"}
          editing={mode.editing}
          onDone={done}
          onCancel={() => setMode({ kind: "idle" })}
        />
      ) : (
        <Button className="self-start" onClick={() => setMode({ kind: "form", editing: null })}>
          {copy.bankAccounts.add}
        </Button>
      )}
    </div>
  );
}

import { formatDateTimeWib, formatRupiah, withdrawalStatusLabels } from "@preloved/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminAction } from "@/components/admin/admin-action";
import { AdminShell, DefinitionList, PartyLink, Section, StatusPill } from "@/components/admin/admin-shell";
import { WithdrawalCompleteForm } from "@/components/admin/withdrawal-complete-form";
import { loadAdminWithdrawal } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { withdrawalTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.withdrawals };

export default async function AdminWithdrawalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const withdrawal = await loadAdminWithdrawal(id);
  if (!withdrawal) notFound();
  const copy = adminCopy.withdrawals;
  const open = withdrawal.status === "requested" || withdrawal.status === "processing";
  return (
    <AdminShell
      active="/admin/withdrawals"
      title={`${adminCopy.nav.withdrawals} · ${formatRupiah(withdrawal.amount)}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={withdrawalTone[withdrawal.status]}>
          {withdrawalStatusLabels[withdrawal.status]}
        </StatusPill>
        {withdrawal.shared_account_owners > 0 ? (
          <StatusPill tone="danger">{copy.sharedOwners(withdrawal.shared_account_owners)}</StatusPill>
        ) : null}
        {withdrawal.first_withdrawal_to_account ? (
          <StatusPill tone="warning">{copy.firstToAccount}</StatusPill>
        ) : null}
      </div>
      <Section title={copy.requester}>
        <DefinitionList
          items={[
            {
              label: adminCopy.common.user,
              value: <PartyLink party={withdrawal.user} />,
            },
            { label: adminCopy.common.amount, value: formatRupiah(withdrawal.amount) },
            { label: copy.fee, value: formatRupiah(withdrawal.admin_fee) },
            { label: copy.net, value: <strong>{formatRupiah(withdrawal.net_amount)}</strong> },
            { label: adminCopy.common.createdAt, value: formatDateTimeWib(withdrawal.created_at) },
            {
              label: copy.processedAt,
              value: withdrawal.processed_at
                ? formatDateTimeWib(withdrawal.processed_at)
                : adminCopy.common.none,
            },
            {
              label: copy.wallet,
              value: (
                <span className="grid grid-cols-[auto_1fr] gap-x-3">
                  <span className="text-muted-foreground">{adminCopy.dashboard.pending}</span>
                  <span>{formatRupiah(withdrawal.wallet.pending)}</span>
                  <span className="text-muted-foreground">{adminCopy.dashboard.available}</span>
                  <span>{formatRupiah(withdrawal.wallet.available)}</span>
                  <span className="text-muted-foreground">{adminCopy.dashboard.locked}</span>
                  <span>{formatRupiah(withdrawal.wallet.locked)}</span>
                </span>
              ),
            },
            ...(withdrawal.rejection_reason
              ? [{ label: copy.rejectionReason, value: withdrawal.rejection_reason }]
              : []),
          ]}
        />
      </Section>
      <Section title={copy.bank}>
        <DefinitionList
          items={[
            { label: copy.bank, value: withdrawal.bank_account.bank_name },
            { label: copy.holder, value: withdrawal.bank_account.account_holder_name },
            {
              label: copy.accountNumber,
              value: <span className="font-mono">{withdrawal.account_number}</span>,
            },
            {
              label: adminCopy.common.status,
              value: withdrawal.bank_account_verified ? copy.verified : copy.unverified,
            },
          ]}
        />
        {withdrawal.bank_account_verified ? null : (
          <div>
            <AdminAction kind="bank.verify" id={withdrawal.bank_account_id} label={copy.verifyBank} />
          </div>
        )}
      </Section>
      {withdrawal.has_proof && withdrawal.proof_url ? (
        <p className="text-sm">
          {copy.proof}:{" "}
          <a
            href={withdrawal.proof_url}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary hover:underline"
          >
            {copy.viewProof}
          </a>
        </p>
      ) : null}
      {open ? (
        <Section title={adminCopy.common.actions}>
          <div className="flex flex-wrap items-start gap-3">
            {withdrawal.status === "requested" ? (
              <AdminAction
                kind="withdrawal.process"
                id={withdrawal.id}
                label={copy.process}
                variant="default"
              />
            ) : null}
            <AdminAction
              kind="withdrawal.reject"
              id={withdrawal.id}
              label={copy.reject}
              variant="destructive"
            />
          </div>
          {withdrawal.status === "processing" ? <WithdrawalCompleteForm id={withdrawal.id} /> : null}
        </Section>
      ) : null}
    </AdminShell>
  );
}

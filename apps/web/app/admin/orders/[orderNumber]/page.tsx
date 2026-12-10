import {
  formatRupiah,
  formatShortDateTimeWib,
  ledgerEntryTypeLabels,
  walletBucketLabels,
} from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell, Cell, DataTable, DefinitionList, Section } from "@/components/admin/admin-shell";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { loadAdminOrder } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.orders };

function Party({ party }: { party: { id: string; name: string; email: string; username: string | null } }) {
  return (
    <Link href={`/admin/users/${party.id}`} className="group flex flex-col">
      <span className="group-hover:underline">{party.name}</span>
      <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
        {party.email}
        {party.username ? <span className="whitespace-nowrap"> · @{party.username}</span> : null}
      </span>
    </Link>
  );
}

export default async function AdminOrderPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  const order = await loadAdminOrder(orderNumber);
  if (!order) notFound();
  const copy = adminCopy.orders;
  return (
    <AdminShell active="/admin/orders" title={order.order_number}>
      <DefinitionList
        items={[
          { label: copy.buyer, value: <Party party={order.buyer} /> },
          { label: copy.seller, value: <Party party={order.seller} /> },
          {
            label: copy.payment,
            value: order.payment_info
              ? `${copy.paymentType}: ${order.payment_info.payment_type ?? adminCopy.common.none} · ${copy.transactionStatus}: ${order.payment_info.transaction_status ?? adminCopy.common.none}`
              : adminCopy.common.none,
          },
        ]}
      />
      <OrderDetailView order={order} actions={null} showOrderNumber={false} />
      <Section title={copy.ledger}>
        {order.ledger.length === 0 ? (
          <p className="text-sm text-muted-foreground">{adminCopy.common.empty}</p>
        ) : (
          <DataTable
            head={[
              adminCopy.common.createdAt,
              adminCopy.common.user,
              adminCopy.users.bucket,
              adminCopy.audit.action,
              adminCopy.common.amount,
              adminCopy.users.balanceAfter,
            ]}
          >
            {order.ledger.map((entry) => (
              <tr key={entry.id}>
                <Cell className="whitespace-nowrap">{formatShortDateTimeWib(entry.created_at)}</Cell>
                <Cell>{entry.user_name}</Cell>
                <Cell>{walletBucketLabels[entry.bucket]}</Cell>
                <Cell>{ledgerEntryTypeLabels[entry.entry_type]}</Cell>
                <Cell className={entry.direction === "debit" ? "text-destructive" : undefined}>
                  {entry.direction === "debit" ? "−" : "+"}
                  {formatRupiah(entry.amount)}
                </Cell>
                <Cell>{formatRupiah(entry.balance_after)}</Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>
    </AdminShell>
  );
}

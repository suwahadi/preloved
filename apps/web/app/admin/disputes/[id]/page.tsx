import { formatDateTimeWib, formatRupiah, offerStatusLabels } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell, DefinitionList, Section } from "@/components/admin/admin-shell";
import { DisputeResolveForm } from "@/components/admin/dispute-resolve-form";
import { DisputeComposer } from "@/components/disputes/dispute-composer";
import { DisputeView } from "@/components/disputes/dispute-view";
import { loadAdminDispute } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.disputes };

export default async function AdminDisputePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dispute = await loadAdminDispute(id);
  if (!dispute) notFound();
  const copy = adminCopy.disputes;
  const names = new Map([
    [dispute.buyer.id, `${dispute.buyer.name} (${adminCopy.orders.buyer})`],
    [dispute.seller.id, `${dispute.seller.name} (${adminCopy.orders.seller})`],
  ]);
  return (
    <AdminShell active="/admin/disputes" title={`${adminCopy.nav.disputes} · ${dispute.order.order_number}`}>
      <DefinitionList
        items={[
          {
            label: adminCopy.orders.buyer,
            value: (
              <Link href={`/admin/users/${dispute.buyer.id}`} className="hover:underline">
                {dispute.buyer.name}
              </Link>
            ),
          },
          {
            label: adminCopy.orders.seller,
            value: (
              <Link href={`/admin/users/${dispute.seller.id}`} className="hover:underline">
                {dispute.seller.name}
              </Link>
            ),
          },
          { label: adminCopy.orders.total, value: formatRupiah(dispute.order.total_amount) },
        ]}
      />
      <p className="text-sm text-muted-foreground">
        {copy.feeInfo(formatRupiah(dispute.platform_fee_amount))}
      </p>
      <DisputeView
        dispute={dispute}
        orderHref={`/admin/orders/${dispute.order.order_number}`}
        actions={
          dispute.actions.resolve ? (
            <DisputeResolveForm
              disputeId={dispute.id}
              partialRefundMax={dispute.partial_refund_max}
              awaitingReturn={dispute.status === "awaiting_return"}
            />
          ) : null
        }
        composer={dispute.actions.message ? <DisputeComposer disputeId={dispute.id} admin /> : null}
      />
      <Section title={copy.chat}>
        {dispute.chat.length === 0 ? (
          <p className="text-sm text-muted-foreground">{copy.noChat}</p>
        ) : (
          <ol className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto rounded-lg border border-border p-3 text-sm">
            {dispute.chat.map((message) => (
              <li key={message.id} className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">
                  {(message.sender_id && names.get(message.sender_id)) ?? message.type} ·{" "}
                  {formatDateTimeWib(message.created_at)}
                </span>
                {message.body ? <span className="whitespace-pre-line">{message.body}</span> : null}
                {message.offer ? (
                  <span>
                    {formatRupiah(message.offer.amount)} · {offerStatusLabels[message.offer.status]}
                  </span>
                ) : null}
                {message.attachments.length > 0 ? (
                  <span className="flex flex-wrap gap-2">
                    {message.attachments.map((attachment) => (
                      <a
                        key={attachment.media_id}
                        href={attachment.large_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <img
                          src={attachment.thumb_url}
                          alt=""
                          width={80}
                          height={80}
                          className="size-20 rounded object-cover"
                        />
                      </a>
                    ))}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </AdminShell>
  );
}

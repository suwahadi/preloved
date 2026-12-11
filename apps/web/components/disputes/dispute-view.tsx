import { type DisputeStatus, formatDateTimeWib, formatRupiah } from "@preloved/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/status-badge";
import { copy } from "@/lib/copy";
import { disputeTone } from "@/lib/status-tones";
import { cn } from "@/lib/utils";

type Attachment = { media_id: string; thumb_url: string; large_url: string };

export type DisputeViewData = {
  status: DisputeStatus;
  status_label: string;
  reason_label: string;
  description: string;
  seller_response_due_at: string;
  seller_responded_at: string | null;
  resolution_label: string | null;
  refund_amount: number | null;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  order: { order_number: string; product_title: string; total_amount: number; status_label: string };
  buyer: { name: string };
  seller: { name: string };
  return_shipment: {
    courier_label: string | null;
    tracking_number: string | null;
    ship_due_at: string | null;
    shipped_at: string | null;
    received_at: string | null;
  } | null;
  messages: Array<{
    id: string;
    sender_role: "buyer" | "seller" | "admin";
    sender_name: string;
    body: string;
    attachments: Attachment[];
    created_at: string;
  }>;
};

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

export function DisputeView({
  dispute,
  orderHref,
  actions,
  composer,
}: {
  dispute: DisputeViewData;
  orderHref: string | null;
  actions?: ReactNode;
  composer?: ReactNode;
}) {
  const awaitingSeller = dispute.status === "awaiting_seller_response" && !dispute.seller_responded_at;
  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-border p-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <Row
            label={copy.disputes.status}
            value={<StatusBadge tone={disputeTone[dispute.status]}>{dispute.status_label}</StatusBadge>}
          />
          <Row
            label={copy.disputes.order}
            value={
              orderHref ? (
                <Link href={orderHref} className="font-mono hover:underline">
                  {dispute.order.order_number}
                </Link>
              ) : (
                <span className="font-mono">{dispute.order.order_number}</span>
              )
            }
          />
          <Row label={copy.orders.product} value={dispute.order.product_title} />
          <Row label={copy.orders.total} value={formatRupiah(dispute.order.total_amount)} />
          <Row label={copy.orders.buyer} value={dispute.buyer.name} />
          <Row label={copy.orders.seller} value={dispute.seller.name} />
          <Row label={copy.disputes.reason} value={dispute.reason_label} />
        </dl>
        <p className="mt-3 whitespace-pre-line text-sm">{dispute.description}</p>
      </section>
      {awaitingSeller ? (
        <Alert variant="info">
          {copy.disputes.sellerDue(formatDateTimeWib(dispute.seller_response_due_at))}
        </Alert>
      ) : null}
      {dispute.resolution_label ? (
        <Alert variant="success">
          <p className="font-semibold">
            {copy.disputes.resolution}: {dispute.resolution_label}
            {dispute.refund_amount
              ? ` · ${copy.disputes.refund} ${formatRupiah(dispute.refund_amount)}`
              : null}
          </p>
          {dispute.resolution_note ? (
            <p className="mt-1 whitespace-pre-line">{dispute.resolution_note}</p>
          ) : null}
        </Alert>
      ) : null}
      {dispute.return_shipment ? (
        <section className="rounded-lg border border-border p-4 text-sm">
          <h2 className="mb-1 font-semibold">{copy.disputes.returnTitle}</h2>
          {dispute.return_shipment.tracking_number ? (
            <p>
              {copy.disputes.returnShipped}: {dispute.return_shipment.courier_label} ·{" "}
              <span className="font-mono">{dispute.return_shipment.tracking_number}</span>
            </p>
          ) : dispute.return_shipment.ship_due_at ? (
            <p>{copy.disputes.returnBody(formatDateTimeWib(dispute.return_shipment.ship_due_at))}</p>
          ) : null}
          {dispute.return_shipment.received_at ? (
            <p className="text-muted-foreground">
              {copy.disputes.returnReceived} · {formatDateTimeWib(dispute.return_shipment.received_at)}
            </p>
          ) : null}
        </section>
      ) : null}
      {actions}
      <section aria-labelledby="dispute-messages" className="flex flex-col gap-3">
        <h2 id="dispute-messages" className="font-semibold">
          {copy.disputes.messages}
        </h2>
        {dispute.messages.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {copy.disputes.noMessages}
          </p>
        ) : (
          <ol className="flex flex-col gap-3">
            {dispute.messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "rounded-lg border border-border p-3 text-sm",
                  message.sender_role === "admin" && "border-foreground/30 bg-muted",
                )}
              >
                <p className="mb-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{message.sender_name}</span> ·{" "}
                  {copy.disputes.roles[message.sender_role]} ·{" "}
                  <time dateTime={message.created_at}>{formatDateTimeWib(message.created_at)}</time>
                </p>
                {message.body ? <p className="whitespace-pre-line">{message.body}</p> : null}
                {message.attachments.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {message.attachments.map((attachment) => (
                      <a key={attachment.media_id} href={attachment.large_url} target="_blank" rel="noopener">
                        <img
                          src={attachment.thumb_url}
                          alt=""
                          width={96}
                          height={96}
                          className="size-24 rounded-md object-cover"
                        />
                      </a>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {composer}
      </section>
    </div>
  );
}

"use client";

import { formatCompactDateTimeWib, formatRupiah } from "@preloved/shared";
import { CreditCard } from "lucide-react";
import type { ReactNode } from "react";
import { FocusPage, FocusSection } from "@/components/layout/focus-page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Invoice } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { paymentTypeLabel } from "@/lib/copy/payments";
import { cn, noBreak } from "@/lib/utils";
import { usePayment } from "./pay-button";
import { PrintButton } from "./print-button";

type PaymentState = Invoice["payment_state"];

const ribbonTones: Record<PaymentState, string> = {
  paid: "bg-dot-success",
  unpaid: "bg-destructive text-[10px]",
  void: "bg-muted-foreground text-[10px]",
};

function when(date: string): string {
  return noBreak(formatCompactDateTimeWib(date));
}

function InvoiceRibbon({ state }: { state: PaymentState }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 right-0 size-[132px] overflow-hidden"
    >
      <div
        data-invoice-stamp={state}
        className={cn(
          "absolute top-[30px] -right-[46px] w-[200px] rotate-45 py-[5px] text-center text-[11px] font-bold tracking-[0.08em] text-white uppercase shadow-sm [-webkit-print-color-adjust:exact] [print-color-adjust:exact]",
          ribbonTones[state],
        )}
      >
        {copy.orders.invoiceStamp[state]}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  wide,
  className,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", wide && "col-span-2", className)}>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-px text-xs leading-relaxed break-words">{children}</dd>
    </div>
  );
}

function timelineFields(invoice: Invoice): Array<{ label: string; value: ReactNode }> {
  const text = copy.orders;
  const paid = invoice.paid_at
    ? [
        { label: text.paidAt, value: when(invoice.paid_at) },
        ...(invoice.payment_type
          ? [{ label: text.paymentMethod, value: paymentTypeLabel(invoice.payment_type) }]
          : []),
      ]
    : [];
  if (invoice.payment_state === "paid") return paid;
  const ordered = { label: text.orderedAt, value: when(invoice.created_at) };
  if (invoice.payment_state === "unpaid") {
    return [
      {
        label: text.payBeforeLabel,
        value: <span className="font-semibold text-destructive">{when(invoice.payment_expires_at)}</span>,
      },
      ordered,
    ];
  }
  const ended =
    invoice.status === "cancelled" && invoice.cancelled_at
      ? { label: text.cancelledAt, value: when(invoice.cancelled_at) }
      : { label: text.expiredAt, value: when(invoice.payment_expires_at) };
  return [ordered, ended, ...paid];
}

export function InvoiceView({ invoice }: { invoice: Invoice }) {
  const text = copy.orders;
  const payment = usePayment();
  const address = invoice.shipping_address;
  const pay = invoice.pay;
  const company = [invoice.platform.legal_name, invoice.platform.address].filter(Boolean);

  const bar = pay ? (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
      <PrintButton compact />
      <Button
        size="lg"
        className="px-3 sm:px-6"
        disabled={payment.pending}
        onClick={() => payment.pay(invoice.order_number, pay.snap_token, pay.redirect_url)}
      >
        <CreditCard aria-hidden="true" className="size-4 shrink-0" />
        {payment.pending ? copy.checkout.paying : text.payNow}
      </Button>
    </div>
  ) : (
    <div className="flex sm:justify-end">
      <PrintButton variant="default" className="w-full sm:w-auto" />
    </div>
  );

  return (
    <FocusPage title={text.invoiceTitle} backHref={`/account/orders/${invoice.order_number}`} bar={bar}>
      <FocusSection className="relative overflow-hidden sm:p-6 print:overflow-visible print:border-0 print:p-0">
        <article data-invoice="" className="flex flex-col">
          <InvoiceRibbon state={invoice.payment_state} />
          <p className="text-sm font-bold text-primary">{invoice.platform.name}</p>
          {company.length ? (
            <p className="mt-1 pr-20 text-[11px] leading-snug whitespace-pre-line text-muted-foreground">
              {company.join("\n")}
            </p>
          ) : null}
          <h2 className="mt-3 text-base font-semibold">{text.invoiceTitle}</h2>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">{invoice.order_number}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-3">
            <Field label={text.billedTo} className="max-sm:col-span-2">
              {invoice.buyer.name}
              <br />
              {invoice.buyer.email}
            </Field>
            <Field label={text.seller}>{invoice.seller.name}</Field>
            <Field label={text.shippingAddress} wide>
              {address.recipient_name} · {address.phone}
              <br />
              {address.full_address}, {address.district}, {address.city_name}, {address.province_name}{" "}
              {address.postal_code}
            </Field>
            {timelineFields(invoice).map((field) => (
              <Field key={field.label} label={field.label}>
                {field.value}
              </Field>
            ))}
          </dl>
          <table className="mt-4 w-full text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] text-muted-foreground">
                <th className="pb-1.5 font-medium">{text.invoiceDetails}</th>
                <th className="pb-1.5 text-right font-medium">{text.invoiceAmount}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border align-top">
                <td className="py-2 pr-3">
                  {invoice.product.title}
                  <span className="mt-px block text-[11px] text-muted-foreground">
                    {invoice.product.brand} · {invoice.product.size}
                  </span>
                </td>
                <td className="py-2 text-right whitespace-nowrap">{formatRupiah(invoice.item_price)}</td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2">{text.shipping}</td>
                <td className="py-2 text-right whitespace-nowrap">
                  {invoice.shipping_cost > 0
                    ? formatRupiah(invoice.shipping_cost)
                    : copy.checkout.freeShipping}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td className="pt-2.5">{text.total}</td>
                <td className="pt-2.5 text-right text-base whitespace-nowrap">
                  {formatRupiah(invoice.total_amount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </article>
      </FocusSection>
      {payment.error ? <Alert variant="error">{payment.error}</Alert> : null}
    </FocusPage>
  );
}

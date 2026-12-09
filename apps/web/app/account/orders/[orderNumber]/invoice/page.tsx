import { formatDateTimeWib, formatRupiah } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/orders/print-button";
import { loadInvoice } from "@/lib/api/orders";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.orders.invoiceTitle,
  robots: { index: false, follow: false },
};

type Params = Promise<{ orderNumber: string }>;

const paymentLabels: Record<string, string> = {
  bank_transfer: "Transfer bank (VA)",
  echannel: "Mandiri Bill",
  qris: "QRIS",
  gopay: "GoPay",
  shopeepay: "ShopeePay",
  credit_card: "Kartu kredit",
  cstore: "Gerai retail",
};

export default async function InvoicePage({ params }: { params: Params }) {
  const { orderNumber } = await params;
  const invoice = await loadInvoice(orderNumber);
  if (!invoice) notFound();
  const address = invoice.shipping_address;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 print:max-w-none print:p-0">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link href={`/account/orders/${invoice.order_number}`} className="text-sm hover:underline">
          ← {copy.common.back}
        </Link>
        <PrintButton />
      </div>
      <article className="flex flex-col gap-6 rounded-lg border border-border p-6 print:border-0">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">{copy.orders.invoiceTitle}</h1>
            <p className="font-mono text-sm">{invoice.order_number}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">{invoice.platform.legal_name || invoice.platform.name}</p>
            {invoice.platform.address ? (
              <p className="whitespace-pre-line text-muted-foreground">{invoice.platform.address}</p>
            ) : null}
          </div>
        </header>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold">{copy.orders.billedTo}</dt>
            <dd>
              {invoice.buyer.name}
              <br />
              {invoice.buyer.email}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{copy.orders.shippingAddress}</dt>
            <dd>
              {address.recipient_name} · {address.phone}
              <br />
              {address.full_address}, {address.district}, {address.city_name}, {address.province_name}{" "}
              {address.postal_code}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">{copy.orders.paidAt}</dt>
            <dd>{formatDateTimeWib(invoice.paid_at)}</dd>
          </div>
          <div>
            <dt className="font-semibold">{copy.orders.paymentMethod}</dt>
            <dd>
              {invoice.payment_type ? (paymentLabels[invoice.payment_type] ?? invoice.payment_type) : "-"}
            </dd>
          </div>
        </dl>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="py-2 font-semibold">{copy.orders.product}</th>
              <th className="py-2 text-right font-semibold">{copy.orders.total}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className="py-2">
                {invoice.product.title}
                <span className="block text-xs text-muted-foreground">
                  {invoice.product.brand} · {invoice.product.size} · {copy.orders.seller}:{" "}
                  {invoice.seller.name}
                </span>
              </td>
              <td className="py-2 text-right">{formatRupiah(invoice.item_price)}</td>
            </tr>
            <tr className="border-b border-border">
              <td className="py-2">{copy.orders.shipping}</td>
              <td className="py-2 text-right">{formatRupiah(invoice.shipping_cost)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td className="py-2 font-semibold">{copy.orders.total}</td>
              <td className="py-2 text-right text-base font-semibold">
                {formatRupiah(invoice.total_amount)}
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  );
}

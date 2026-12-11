import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/orders/invoice-view";
import { loadInvoice } from "@/lib/api/orders";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.orders.invoiceTitle,
  robots: { index: false, follow: false },
};

type Params = Promise<{ orderNumber: string }>;

export default async function InvoicePage({ params }: { params: Params }) {
  const { orderNumber } = await params;
  const invoice = await loadInvoice(orderNumber);
  if (!invoice) notFound();
  return <InvoiceView invoice={invoice} />;
}

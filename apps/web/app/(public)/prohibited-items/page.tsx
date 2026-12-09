import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { copy } from "@/lib/copy";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: copy.nav.prohibitedItems,
  alternates: { canonical: "/prohibited-items" },
};

export default function ProhibitedItemsPage() {
  return <LegalPage type="prohibited_items" title={copy.nav.prohibitedItems} />;
}

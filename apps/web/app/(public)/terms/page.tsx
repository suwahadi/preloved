import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { copy } from "@/lib/copy";

export const revalidate = 3600;

export const metadata: Metadata = { title: copy.nav.terms, alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return <LegalPage type="terms" title={copy.nav.terms} />;
}

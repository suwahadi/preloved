import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { copy } from "@/lib/copy";

export const revalidate = 3600;

export const metadata: Metadata = { title: copy.nav.privacy, alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return <LegalPage type="privacy" title={copy.nav.privacy} />;
}

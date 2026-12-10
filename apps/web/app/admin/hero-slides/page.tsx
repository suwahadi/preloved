import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { HeroSlidesManager } from "@/components/admin/hero-slides-manager";
import { loadAdminHeroSlides } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.heroSlides };

export default async function AdminHeroSlidesPage() {
  const slides = await loadAdminHeroSlides();
  return (
    <AdminShell active="/admin/hero-slides" title={adminCopy.nav.heroSlides}>
      <HeroSlidesManager slides={slides} />
    </AdminShell>
  );
}

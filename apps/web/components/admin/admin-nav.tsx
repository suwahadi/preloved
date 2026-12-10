"use client";

import {
  Ban,
  Banknote,
  Calculator,
  Download,
  FileText,
  Flag,
  FolderTree,
  GalleryHorizontal,
  LayoutDashboard,
  PackageSearch,
  Palette,
  Ruler,
  Scale,
  ScrollText,
  Settings,
  Shapes,
  ShoppingBag,
  Star,
  Tag,
  Users,
} from "lucide-react";
import { bestMatch, type SideNavGroup, SideNavigation } from "@/components/navigation/side-navigation";
import { adminCopy } from "@/lib/copy/admin";

const nav = adminCopy.nav;

const adminGroups = [
  {
    label: nav.groups.overview,
    links: [{ href: "/admin", label: nav.dashboard, icon: LayoutDashboard }],
  },
  {
    label: nav.groups.transactions,
    links: [
      { href: "/admin/withdrawals", label: nav.withdrawals, icon: Banknote },
      { href: "/admin/disputes", label: nav.disputes, icon: Scale },
      { href: "/admin/orders", label: nav.orders, icon: ShoppingBag },
      { href: "/admin/reconciliation", label: nav.reconciliation, icon: Calculator },
    ],
  },
  {
    label: nav.groups.moderation,
    links: [
      { href: "/admin/products", label: nav.products, icon: PackageSearch },
      { href: "/admin/users", label: nav.users, icon: Users },
      { href: "/admin/reports", label: nav.reports, icon: Flag },
      { href: "/admin/reviews", label: nav.reviews, icon: Star },
      { href: "/admin/keywords", label: nav.keywords, icon: Ban },
    ],
  },
  {
    label: nav.groups.masterData,
    links: [
      { href: "/admin/brands", label: nav.brands, icon: Tag },
      { href: "/admin/categories", label: nav.categories, icon: FolderTree },
      { href: "/admin/styles", label: nav.styles, icon: Shapes },
      { href: "/admin/sizes", label: nav.sizes, icon: Ruler },
      { href: "/admin/colors", label: nav.colors, icon: Palette },
    ],
  },
  {
    label: nav.groups.system,
    links: [
      { href: "/admin/hero-slides", label: nav.heroSlides, icon: GalleryHorizontal },
      { href: "/admin/legal", label: nav.legal, icon: FileText },
      { href: "/admin/audit-logs", label: nav.auditLogs, icon: ScrollText },
      { href: "/admin/exports", label: nav.exports, icon: Download },
      { href: "/admin/settings", label: nav.settings, icon: Settings },
    ],
  },
] as const satisfies ReadonlyArray<SideNavGroup>;

export type AdminPath = (typeof adminGroups)[number]["links"][number]["href"];

const adminHrefs: ReadonlyArray<AdminPath> = adminGroups.flatMap((group) =>
  group.links.map((link): AdminPath => link.href),
);

export function adminPathFor(pathname: string): AdminPath {
  const match = bestMatch(adminHrefs, pathname, "/admin");
  return adminHrefs.find((href) => href === match) ?? "/admin";
}

export function AdminNavigation({ active }: { active: AdminPath }) {
  return <SideNavigation groups={adminGroups} active={active} labels={nav} />;
}

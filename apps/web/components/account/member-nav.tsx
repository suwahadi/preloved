"use client";

import {
  Ban,
  Heart,
  Inbox,
  Landmark,
  Mail,
  MapPin,
  Package,
  ShieldCheck,
  Star,
  Store,
  Trash,
  TreePalm,
  UserCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { bestMatch, type SideNavGroup, SideNavigation } from "@/components/navigation/side-navigation";
import { copy } from "@/lib/copy";

const nav = copy.nav;
const groupLabels = copy.memberNav.groups;

export const memberGroups = [
  {
    label: groupLabels.shopping,
    links: [
      { href: "/account/orders", label: nav.myOrders, icon: Package },
      { href: "/account/wishlist", label: nav.wishlist, icon: Heart },
      { href: "/account/following", label: nav.following, icon: UserCheck },
    ],
  },
  {
    label: groupLabels.selling,
    links: [
      { href: "/dashboard/products", label: nav.myListings, icon: Store },
      { href: "/dashboard/orders", label: nav.incomingOrders, icon: Inbox },
      { href: "/dashboard/reviews", label: nav.reviews, icon: Star },
      { href: "/dashboard/vacation", label: nav.vacation, icon: TreePalm },
    ],
  },
  {
    label: groupLabels.finance,
    links: [
      { href: "/account/wallet", label: nav.wallet, icon: Wallet },
      { href: "/account/bank-accounts", label: nav.bankAccounts, icon: Landmark },
    ],
  },
  {
    label: groupLabels.settings,
    links: [
      { href: "/account/profile", label: nav.profile, icon: UserRound },
      { href: "/account/addresses", label: nav.addresses, icon: MapPin },
      { href: "/account/security", label: nav.security, icon: ShieldCheck },
      { href: "/account/notifications", label: nav.notificationSettings, icon: Mail },
      { href: "/account/blocked-users", label: nav.blockedUsers, icon: Ban },
      { href: "/account/delete", label: nav.deleteAccount, icon: Trash, tone: "danger" },
    ],
  },
] as const satisfies ReadonlyArray<SideNavGroup>;

export type MemberPath = (typeof memberGroups)[number]["links"][number]["href"];

const memberHrefs: ReadonlyArray<string> = memberGroups.flatMap((group) =>
  group.links.map((link): string => link.href),
);

export function MemberNavigation({ active }: { active?: MemberPath }) {
  const pathname = usePathname();
  const current = active ?? bestMatch(memberHrefs, pathname, "");
  return (
    <SideNavigation groups={memberGroups} active={current} labels={copy.memberNav} mobileDrawer={false} />
  );
}

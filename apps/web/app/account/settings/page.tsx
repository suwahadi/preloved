import { Ban, Landmark, Mail, MapPin, ShieldCheck, Trash, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { LogoutRow } from "@/components/account/hub-actions";
import { MenuGroup, MenuLink } from "@/components/account/menu-list";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.settingsMenu.title,
  robots: { index: false, follow: false },
};

const text = copy.settingsMenu;

export default function AccountSettingsPage() {
  return (
    <AccountShell title={text.title}>
      <div className="flex max-w-xl flex-col gap-4">
        <MenuGroup label={copy.nav.profile}>
          <MenuLink href="/account/profile" icon={UserRound} label={text.editProfile} />
          <MenuLink href="/account/security" icon={ShieldCheck} label={text.security} />
          <MenuLink href="/account/notifications" icon={Mail} label={text.notifications} />
        </MenuGroup>
        <MenuGroup label={copy.memberNav.groups.finance}>
          <MenuLink href="/account/addresses" icon={MapPin} label={text.addresses} />
          <MenuLink href="/account/bank-accounts" icon={Landmark} label={text.bankAccounts} />
        </MenuGroup>
        <MenuGroup label={copy.memberNav.groups.settings}>
          <MenuLink href="/account/blocked-users" icon={Ban} label={text.blockedUsers} />
          <MenuLink href="/account/delete" icon={Trash} label={text.deleteAccount} tone="danger" />
        </MenuGroup>
        <MenuGroup label={copy.common.logout}>
          <LogoutRow />
        </MenuGroup>
      </div>
    </AccountShell>
  );
}

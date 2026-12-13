"use client";

import { addDays, formatDateWib, toWibIso, VACATION_MAX_DAYS } from "@preloved/shared";
import { ChevronRight, LogOut, Share2, TreePalm } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";
import { MenuIcon, MenuText, menuRowClass } from "./menu-list";

const text = copy.hub;

export function ShareShopRow({ username, name }: { username: string; name: string }) {
  const toast = useToast();

  async function share() {
    const url = `${window.location.origin}/sellers/${username}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: text.shareShopTitle(name), url });
        return;
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(text.shareShopCopied);
    } catch {
      toast.error(text.shareShopFailed);
    }
  }

  return (
    <li>
      <button type="button" onClick={share} className={menuRowClass}>
        <MenuIcon icon={Share2} />
        <MenuText label={text.shareShop} hint={`/sellers/${username}`} />
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

function vacationEnd(): Date {
  return new Date(addDays(new Date(), VACATION_MAX_DAYS).getTime() - 60_000);
}

export function VacationToggleRow({
  checked,
  startsAt,
  endsAt,
}: {
  checked: boolean;
  startsAt: string | null;
  endsAt: string | null;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const save = useAction(
    async (range: { starts_at: string; ends_at: string } | null) =>
      unwrap(
        api.users.me.vacation.$patch({
          json: range ?? { starts_at: null, ends_at: null },
        }),
      ),
    { errorToast: true },
  );
  const toast = useToast();
  const scheduled = checked && startsAt !== null && new Date(startsAt).getTime() > Date.now();
  const hint =
    checked && endsAt
      ? scheduled && startsAt
        ? text.vacationScheduled(formatDateWib(startsAt))
        : text.vacationUntil(formatDateWib(endsAt))
      : undefined;

  async function toggle() {
    if (checked) {
      const confirmed = await confirm({
        title: text.vacationOffTitle,
        description: text.vacationOffBody,
        confirmLabel: text.vacationOffConfirm,
        tone: "danger",
      });
      if (!confirmed) return;
      if (await save.run(null)) {
        toast.success(copy.vacation.stopped);
        router.refresh();
      }
      return;
    }
    const end = vacationEnd();
    const confirmed = await confirm({
      title: text.vacationOnTitle,
      description: text.vacationOnBody(formatDateWib(end)),
      confirmLabel: text.vacationOnConfirm,
      tone: "primary",
    });
    if (!confirmed) return;
    if (await save.run({ starts_at: toWibIso(new Date()), ends_at: toWibIso(end) })) {
      toast.success(copy.vacation.saved);
      router.refresh();
    }
  }

  return (
    <li>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={save.pending}
        onClick={toggle}
        className={menuRowClass}
      >
        <MenuIcon icon={TreePalm} />
        <MenuText label={copy.nav.vacation} hint={hint} />
        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
            checked ? "bg-primary" : "bg-input",
          )}
        >
          <span
            className={cn(
              "inline-block size-5 rounded-full bg-background shadow transition-transform",
              checked ? "translate-x-[22px]" : "translate-x-0.5",
            )}
          />
        </span>
      </button>
    </li>
  );
}

export function LogoutRow() {
  const router = useRouter();
  const confirm = useConfirm();
  const logout = useAction(async () => unwrap(api.auth.logout.$post()), { errorToast: true });

  async function onClick() {
    const confirmed = await confirm({
      title: copy.settingsMenu.logoutTitle,
      description: copy.settingsMenu.logoutBody,
      confirmLabel: copy.common.logout,
      tone: "danger",
    });
    if (!confirmed) return;
    if (await logout.run()) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <li>
      <button type="button" onClick={onClick} disabled={logout.pending} className={menuRowClass}>
        <MenuIcon icon={LogOut} tone="danger" />
        <MenuText label={copy.common.logout} tone="danger" />
      </button>
    </li>
  );
}

export function DesktopRedirect({ to, query }: { to: string; query: string }) {
  const router = useRouter();
  useEffect(() => {
    const media = window.matchMedia(query);
    const follow = () => {
      if (media.matches) router.replace(to);
    };
    follow();
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, [router, to, query]);
  return null;
}

"use client";

import { Archive, ArchiveRestore, Eye, type LucideIcon, MoreHorizontal, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MenuIcon, MenuText, menuRowClass } from "@/components/account/menu-list";
import { Button } from "@/components/ui/button";
import { type ConfirmOptions, useConfirm } from "@/components/ui/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

type Action = "publish" | "archive" | "unarchive" | "delete";

const allowed: Record<string, Action[]> = {
  draft: ["publish", "archive", "delete"],
  pending_review: ["archive", "delete"],
  rejected: ["archive", "delete"],
  active: ["archive", "delete"],
  archived: ["unarchive", "delete"],
  reserved: [],
  sold: [],
};

const labels: Record<Action, string> = {
  publish: copy.dashboard.publish,
  archive: copy.dashboard.archive,
  unarchive: copy.dashboard.unarchive,
  delete: copy.dashboard.remove,
};

const icons: Record<Action, LucideIcon> = {
  publish: Send,
  archive: Archive,
  unarchive: ArchiveRestore,
  delete: Trash2,
};

const publicStatuses: ReadonlyArray<string> = ["active", "reserved", "sold"];

const dialogs = copy.dialogs;

const confirmations: Partial<Record<Action, ConfirmOptions>> = {
  delete: {
    title: dialogs.deleteListing.title,
    description: dialogs.deleteListing.body,
    confirmLabel: dialogs.deleteListing.action,
    tone: "danger",
  },
  archive: {
    title: dialogs.archiveListing.title,
    description: dialogs.archiveListing.body,
    confirmLabel: dialogs.archiveListing.action,
    tone: "danger",
  },
};

function useListingAction(productId: string, redirectAfterDelete?: string) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const action = useAction(
    async (kind: Action) => {
      const param = { param: { id: productId } };
      if (kind === "publish") return unwrap(api.products[":id"].publish.$post(param));
      if (kind === "archive") return unwrap(api.products[":id"].archive.$post(param));
      if (kind === "unarchive") return unwrap(api.products[":id"].unarchive.$post(param));
      return unwrap(api.products[":id"].$delete(param));
    },
    { errorToast: true },
  );

  async function perform(kind: Action) {
    const confirmation = confirmations[kind];
    if (confirmation && !(await confirm(confirmation))) return;
    const result = await action.run(kind);
    if (!result) return;
    if (kind === "publish") {
      const nextStatus = "status" in result.data ? result.data.status : null;
      if (nextStatus === "active") track("listing_publish");
      toast.success(
        nextStatus === "pending_review" ? copy.dashboard.pendingReview : copy.dashboard.published,
      );
    }
    if (kind === "archive") toast.success(dialogs.archiveListing.done);
    if (kind === "unarchive") toast.success(dialogs.unarchiveListing.done);
    if (kind === "delete") {
      toast.success(dialogs.deleteListing.done);
      if (redirectAfterDelete) {
        router.push(redirectAfterDelete);
        return;
      }
    }
    router.refresh();
  }

  return { perform, pending: action.pending };
}

export function ListingActions({
  productId,
  status,
  redirectAfterDelete,
}: {
  productId: string;
  status: string;
  redirectAfterDelete?: string;
}) {
  const { perform, pending } = useListingAction(productId, redirectAfterDelete);
  const actions = allowed[status] ?? [];
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((kind) => (
        <Button
          key={kind}
          size="sm"
          variant={kind === "publish" ? "default" : kind === "delete" ? "destructive-outline" : "outline"}
          disabled={pending}
          onClick={() => perform(kind)}
        >
          {labels[kind]}
        </Button>
      ))}
    </div>
  );
}

export function ListingRowActions({
  productId,
  status,
  slug,
  title,
}: {
  productId: string;
  status: string;
  slug: string;
  title: string;
}) {
  const { perform, pending } = useListingAction(productId);
  const [open, setOpen] = useState(false);
  const canView = publicStatuses.includes(status);
  const actions = allowed[status] ?? [];
  const menuActions = actions.filter((kind) => kind !== "publish");
  const hasMenu = canView || menuActions.length > 0;

  function choose(kind: Action) {
    setOpen(false);
    void perform(kind);
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      {actions.includes("publish") ? (
        <Button size="sm" disabled={pending} onClick={() => perform("publish")}>
          {labels.publish}
        </Button>
      ) : null}
      {hasMenu ? (
        <button
          type="button"
          aria-label={copy.dashboard.moreActions(title)}
          aria-haspopup="dialog"
          disabled={pending}
          onClick={() => setOpen(true)}
          className="flex size-10 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-50"
        >
          <MoreHorizontal aria-hidden="true" className="size-5" />
        </button>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <ul className="-mx-5 divide-y divide-border border-y border-border sm:-mx-6">
          {canView ? (
            <li>
              <Link href={`/products/${slug}`} className={menuRowClass} onClick={() => setOpen(false)}>
                <MenuIcon icon={Eye} />
                <MenuText label={copy.dashboard.view} />
              </Link>
            </li>
          ) : null}
          {menuActions.map((kind) => (
            <li key={kind}>
              <button type="button" className={menuRowClass} onClick={() => choose(kind)}>
                <MenuIcon icon={icons[kind]} tone={kind === "delete" ? "danger" : "default"} />
                <MenuText label={labels[kind]} tone={kind === "delete" ? "danger" : undefined} />
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}

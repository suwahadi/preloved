"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { type ConfirmOptions, useConfirm } from "@/components/ui/confirm-dialog";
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

export function ListingActions({
  productId,
  status,
  redirectAfterDelete,
}: {
  productId: string;
  status: string;
  redirectAfterDelete?: string;
}) {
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

  const actions = allowed[status] ?? [];
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((kind) => (
        <Button
          key={kind}
          size="sm"
          variant={kind === "publish" ? "default" : "outline"}
          className={kind === "delete" ? "text-destructive hover:text-destructive" : undefined}
          disabled={action.pending}
          onClick={() => perform(kind)}
        >
          {labels[kind]}
        </Button>
      ))}
    </div>
  );
}

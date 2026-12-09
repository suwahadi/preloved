"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

export function ListingActions({
  productId,
  status,
  redirectAfterDelete,
  compact,
}: {
  productId: string;
  status: string;
  redirectAfterDelete?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const action = useAction(async (kind: Action) => {
    const param = { param: { id: productId } };
    if (kind === "publish") return unwrap(api.products[":id"].publish.$post(param));
    if (kind === "archive") return unwrap(api.products[":id"].archive.$post(param));
    if (kind === "unarchive") return unwrap(api.products[":id"].unarchive.$post(param));
    return unwrap(api.products[":id"].$delete(param));
  });

  async function perform(kind: Action) {
    if (kind === "delete" && !window.confirm(copy.dashboard.confirmRemove)) return;
    if (kind === "archive" && !window.confirm(copy.dashboard.confirmArchive)) return;
    setNotice(null);
    const result = await action.run(kind);
    if (!result) return;
    if (kind === "publish") {
      const nextStatus = "status" in result.data ? result.data.status : null;
      if (nextStatus === "active") track("listing_publish");
      setNotice(nextStatus === "pending_review" ? copy.dashboard.pendingReview : copy.dashboard.published);
    }
    if (kind === "delete" && redirectAfterDelete) {
      router.push(redirectAfterDelete);
      return;
    }
    router.refresh();
  }

  const actions = allowed[status] ?? [];
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {actions.map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant={kind === "publish" ? "default" : kind === "delete" ? "ghost" : "outline"}
            disabled={action.pending}
            onClick={() => perform(kind)}
          >
            {labels[kind]}
          </Button>
        ))}
      </div>
      {notice && !compact ? <Alert variant="success">{notice}</Alert> : null}
      {action.error ? <Alert variant="error">{action.error}</Alert> : null}
    </div>
  );
}

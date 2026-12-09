import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DisputeActions } from "@/components/disputes/dispute-actions";
import { DisputeComposer } from "@/components/disputes/dispute-composer";
import { DisputeView } from "@/components/disputes/dispute-view";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadDispute } from "@/lib/api/finance";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.disputes.title,
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;

export default async function DisputePage({ params }: { params: Params }) {
  const { id } = await params;
  const dispute = await loadDispute(id);
  if (!dispute) notFound();
  const orderHref =
    dispute.viewer_role === "seller"
      ? `/dashboard/orders/${dispute.order.order_number}`
      : `/account/orders/${dispute.order.order_number}`;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <LiveRefresh events={["order.updated", "notification.created"]} />
      <h1 className="text-2xl font-semibold">{copy.disputes.title}</h1>
      <DisputeView
        dispute={dispute}
        orderHref={orderHref}
        actions={<DisputeActions dispute={dispute} />}
        composer={dispute.actions.message ? <DisputeComposer disputeId={dispute.id} /> : null}
      />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { DashboardShell } from "@/components/account/account-nav";
import { emptyListingDraft, ListingForm } from "@/components/dashboard/listing-form";
import { Alert } from "@/components/ui/alert";
import { loadListingMasters } from "@/lib/api/masters";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { serverEnv } from "@/lib/server-env";

export const metadata: Metadata = {
  title: copy.dashboard.newListing,
  robots: { index: false, follow: false },
};

export default async function NewListingPage() {
  const [masters, me] = await Promise.all([loadListingMasters(), getCurrentUser()]);
  return (
    <DashboardShell active="/dashboard/products" title={copy.dashboard.newListing} back="/dashboard/products">
      {me && !me.flags.seller_ready ? (
        <Alert variant="warning">
          {copy.dashboard.sellerNotReady}{" "}
          <Link href="/account/profile" className="font-medium underline">
            {copy.dashboard.completeProfile}
          </Link>
        </Alert>
      ) : null}
      <ListingForm
        masters={masters}
        initial={emptyListingDraft}
        productId={null}
        maxImages={serverEnv.productMaxImages}
      />
    </DashboardShell>
  );
}

import type { Metadata } from "next";
import {
  InboxLayout,
  InboxPlaceholder,
  type InboxWindow,
  parseInboxRole,
} from "@/components/chat/inbox-layout";
import { loadInboxWindow } from "@/lib/api/chat";
import { isApiError } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.inbox.title,
  robots: { index: false, follow: false },
};

export default async function InboxRoute({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const role = parseInboxRole(firstParam(params.role));
  const page = Math.max(1, Number(firstParam(params.page) ?? "1") || 1);
  let inbox: InboxWindow | null = null;
  let error: string | null = null;
  try {
    inbox = await loadInboxWindow(role, page);
  } catch (caught) {
    error = isApiError(caught) ? caught.message : copy.common.unexpectedError;
  }
  return (
    <InboxLayout path="/inbox" role={role} inbox={inbox} error={error} activeId={null}>
      <InboxPlaceholder />
    </InboxLayout>
  );
}

import { formatRelativeTime } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/catalog/avatar";
import { LoadMoreList } from "@/components/pagination/load-more-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { ListRowsSkeleton } from "@/components/skeletons/lists";
import { Alert } from "@/components/ui/alert";
import { loadInboxWindow } from "@/lib/api/chat";
import type { ConversationSummary, InboxPage } from "@/lib/api/chat-types";
import { isApiError } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: copy.inbox.title,
  robots: { index: false, follow: false },
};

const tabs = [
  { role: null, label: copy.inbox.all },
  { role: "buying", label: copy.inbox.buying },
  { role: "selling", label: copy.inbox.selling },
] as const;

function ConversationRow({ conversation }: { conversation: ConversationSummary }) {
  return (
    <Link href={`/inbox/${conversation.id}`} className="flex items-center gap-3 p-3 hover:bg-muted">
      <Avatar name={conversation.counterpart.name} url={conversation.counterpart.avatar_url} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={cn("truncate text-sm", conversation.unread_count > 0 && "font-semibold")}>
            {conversation.counterpart.name}
          </p>
          {conversation.last_message_at ? (
            <time dateTime={conversation.last_message_at} className="shrink-0 text-xs text-muted-foreground">
              {formatRelativeTime(conversation.last_message_at)}
            </time>
          ) : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">{conversation.product.title}</p>
        <p
          className={cn(
            "truncate text-sm text-muted-foreground",
            conversation.unread_count > 0 && "text-foreground",
          )}
        >
          {conversation.last_message_preview}
        </p>
      </div>
      {conversation.product.thumb_url ? (
        <img
          src={conversation.product.thumb_url}
          alt=""
          width={44}
          height={55}
          loading="lazy"
          className="h-14 w-11 shrink-0 rounded object-cover"
        />
      ) : null}
      {conversation.unread_count > 0 ? (
        <span className="rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">
          <span className="sr-only">{copy.inbox.unread(conversation.unread_count)}</span>
          <span aria-hidden="true">{conversation.unread_count}</span>
        </span>
      ) : null}
    </Link>
  );
}

export default async function InboxRoute({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const roleParam = firstParam(params.role);
  const role = roleParam === "buying" || roleParam === "selling" ? roleParam : null;
  const page = Math.max(1, Number(firstParam(params.page) ?? "1") || 1);
  let inbox: { page: InboxPage; firstPage: number } | null = null;
  let error: string | null = null;
  try {
    inbox = await loadInboxWindow(role, page);
  } catch (caught) {
    error = isApiError(caught) ? caught.message : copy.common.unexpectedError;
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <LiveRefresh events={["message.created", "conversation.updated"]} />
      <h1 className="text-2xl font-semibold">{copy.inbox.title}</h1>
      <nav aria-label={copy.inbox.title} className="mt-4 flex gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.role ? `/inbox?role=${tab.role}` : "/inbox"}
            aria-current={tab.role === role ? "page" : undefined}
            className={cn(
              "rounded-full border border-border px-3 py-1 text-sm",
              tab.role === role && "border-primary bg-primary text-primary-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {error ? (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      ) : null}
      {inbox && inbox.page.data.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border p-10 text-center">
          <p className="text-sm font-medium">{copy.inbox.empty}</p>
          <p className="mt-1 text-sm text-muted-foreground">{copy.inbox.emptyHint}</p>
        </div>
      ) : null}
      {inbox && inbox.page.data.length > 0 ? (
        <div className="mt-4">
          <LoadMoreList
            path="/inbox"
            params={role ? { role } : {}}
            items={inbox.page.data.map((conversation) => ({
              id: conversation.id,
              node: <ConversationRow conversation={conversation} />,
            }))}
            meta={inbox.page.meta}
            firstPage={inbox.firstPage}
            noun="conversations"
            placeholder={<ListRowsSkeleton rows={3} />}
          />
        </div>
      ) : null}
    </div>
  );
}

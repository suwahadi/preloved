import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/catalog/avatar";
import { LoadMoreList } from "@/components/pagination/load-more-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { ListRowsSkeleton } from "@/components/skeletons/lists";
import { Alert } from "@/components/ui/alert";
import { RelativeTime } from "@/components/ui/relative-time";
import type { ConversationSummary, InboxPage } from "@/lib/api/chat-types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export type InboxRole = "buying" | "selling" | null;

export type InboxWindow = { page: InboxPage; firstPage: number };

const tabs = [
  { role: null, label: copy.inbox.all },
  { role: "buying", label: copy.inbox.buying },
  { role: "selling", label: copy.inbox.selling },
] as const;

export function parseInboxRole(value: string | null | undefined): InboxRole {
  return value === "buying" || value === "selling" ? value : null;
}

function withRole(path: string, role: InboxRole): string {
  return role ? `${path}?role=${role}` : path;
}

function ConversationRow({
  conversation,
  role,
  active,
}: {
  conversation: ConversationSummary;
  role: InboxRole;
  active: boolean;
}) {
  return (
    <Link
      href={withRole(`/inbox/${conversation.id}`, role)}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 p-3 hover:bg-muted",
        active && "bg-primary/5 hover:bg-primary/10",
      )}
    >
      <Avatar name={conversation.counterpart.name} url={conversation.counterpart.avatar_url} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={cn("truncate text-sm", conversation.unread_count > 0 && "font-semibold")}>
            {conversation.counterpart.name}
          </p>
          {conversation.last_message_at ? (
            <RelativeTime
              value={conversation.last_message_at}
              className="shrink-0 text-xs text-muted-foreground"
            />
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

function InboxTabs({ path, role }: { path: string; role: InboxRole }) {
  return (
    <nav aria-label={copy.inbox.title} className="flex gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.label}
          href={withRole(path, tab.role)}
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
  );
}

export function InboxEmpty() {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 text-center">
      <p className="text-sm font-medium">{copy.inbox.empty}</p>
      <p className="mt-1 text-sm text-muted-foreground">{copy.inbox.emptyHint}</p>
    </div>
  );
}

export function InboxPlaceholder() {
  return (
    <div className="flex h-full min-h-80 flex-col items-center justify-center gap-2 p-10 text-center">
      <MessagesSquare aria-hidden="true" className="size-10 text-muted-foreground" />
      <p className="text-sm font-medium">{copy.inbox.selectTitle}</p>
      <p className="max-w-xs text-sm text-muted-foreground">{copy.inbox.selectHint}</p>
    </div>
  );
}

export function InboxLayout({
  path,
  role,
  inbox,
  error,
  activeId,
  children,
}: {
  path: string;
  role: InboxRole;
  inbox: InboxWindow | null;
  error: string | null;
  activeId: string | null;
  children: ReactNode;
}) {
  const selected = activeId !== null;
  const conversations = inbox?.page.data ?? [];
  const isEmpty = inbox !== null && conversations.length === 0 && !selected;
  return (
    <div data-inbox="" className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <LiveRefresh events={["message.created", "conversation.updated"]} />
      {selected ? (
        <p className="text-2xl font-semibold max-lg:hidden">{copy.inbox.title}</p>
      ) : (
        <h1 className="text-2xl font-semibold">{copy.inbox.title}</h1>
      )}
      {error ? <Alert variant="error">{error}</Alert> : null}
      {isEmpty ? (
        <>
          <InboxTabs path={path} role={role} />
          <InboxEmpty />
        </>
      ) : (
        <div className="lg:grid lg:min-h-[560px] lg:grid-cols-[340px_minmax(0,1fr)] lg:rounded-lg lg:border lg:border-border">
          <aside
            aria-label={copy.inbox.title}
            className={cn(
              "flex flex-col gap-4 lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:p-3 lg:[scrollbar-width:thin]",
              selected && "max-lg:hidden",
            )}
          >
            <InboxTabs path={path} role={role} />
            {inbox && conversations.length > 0 ? (
              <LoadMoreList
                path={path}
                params={role ? { role } : {}}
                items={conversations.map((conversation) => ({
                  id: conversation.id,
                  node: (
                    <ConversationRow
                      conversation={conversation}
                      role={role}
                      active={conversation.id === activeId}
                    />
                  ),
                }))}
                meta={inbox.page.meta}
                firstPage={inbox.firstPage}
                noun="conversations"
                className="lg:rounded-none lg:border-0"
                placeholder={<ListRowsSkeleton rows={3} />}
              />
            ) : null}
          </aside>
          <section
            className={cn("min-w-0 lg:border-l lg:border-border lg:p-4", !selected && "max-lg:hidden")}
          >
            {children}
          </section>
        </div>
      )}
    </div>
  );
}

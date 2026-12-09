import { formatRupiah } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/catalog/avatar";
import { ChatThread } from "@/components/chat/chat-thread";
import { BlockButton } from "@/components/moderation/block-button";
import { ReportButton } from "@/components/moderation/report-button";
import { Alert } from "@/components/ui/alert";
import { loadConversation, loadMessages } from "@/lib/api/chat";
import { isApiError } from "@/lib/api/errors";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.inbox.title,
  robots: { index: false, follow: false },
};

type Params = Promise<{ conversationId: string }>;

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { conversationId } = await params;
  const me = await getCurrentUser();
  if (!me) redirect(`/login?next=/inbox/${conversationId}`);
  if (!me.flags.email_verified) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <Alert variant="warning">{copy.inbox.verifyRequired}</Alert>
      </div>
    );
  }
  let detail: Awaited<ReturnType<typeof loadConversation>>;
  try {
    detail = await loadConversation(conversationId);
  } catch (error) {
    if (isApiError(error) && error.status === 404) notFound();
    throw error;
  }
  if (!detail) notFound();
  const messages = await loadMessages(conversationId);
  const openOffer = firstParam((await searchParams).offer) === "1";
  const counterpart = detail.counterpart;
  const counterpartHref =
    detail.role === "buying" && counterpart.username ? `/sellers/${counterpart.username}` : null;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <Link href="/inbox" className="text-sm text-muted-foreground hover:underline">
        ← {copy.inbox.back}
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <Avatar name={counterpart.name} url={counterpart.avatar_url} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">
            {counterpartHref ? (
              <Link href={counterpartHref} className="hover:underline">
                {counterpart.name}
              </Link>
            ) : (
              counterpart.name
            )}
          </h1>
          {counterpart.username ? (
            <p className="text-xs text-muted-foreground">@{counterpart.username}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <ReportButton targetType="user" targetId={counterpart.id} />
          <BlockButton userId={counterpart.id} initialBlocked={detail.blocked_by_me} />
        </div>
      </header>
      <Link
        href={`/products/${detail.product.slug}`}
        className="flex items-center gap-3 rounded-lg border border-border p-2 hover:bg-muted"
      >
        {detail.product.thumb_url ? (
          <img
            src={detail.product.thumb_url}
            alt=""
            width={48}
            height={60}
            className="h-15 w-12 rounded object-cover"
          />
        ) : null}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{detail.product.title}</p>
          <p className="text-sm">{formatRupiah(detail.product.price)}</p>
        </div>
        <span className="ml-auto text-xs text-muted-foreground">{copy.inbox.viewProduct}</span>
      </Link>
      <ChatThread
        initialDetail={detail}
        initialMessages={messages.data}
        initialCursor={messages.meta.next_cursor}
        viewerId={me.user.id}
        openOffer={openOffer}
      />
    </div>
  );
}

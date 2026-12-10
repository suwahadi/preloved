import "server-only";
import { loadPageWindow } from "../listing-window";
import type {
  BlockedUser,
  ConversationDetail,
  InboxPage,
  MessagesPage,
  NotificationsPage,
} from "./chat-types";
import { isApiError, unwrap } from "./errors";
import { sessionApi } from "./server";

export async function loadInboxWindow(
  role: "buying" | "selling" | null,
  page: number,
): Promise<{ page: InboxPage; firstPage: number }> {
  const outcome = await loadPageWindow(page, async (target) => ({ result: await loadInbox(role, target) }));
  if ("error" in outcome) throw new Error(outcome.error);
  return { page: outcome.result, firstPage: outcome.firstPage };
}

export async function loadInbox(role: "buying" | "selling" | null, page: number): Promise<InboxPage> {
  const client = await sessionApi();
  const query: Record<string, string> = { page: String(page) };
  if (role) query.role = role;
  return unwrap(client.conversations.$get({ query }));
}

export async function loadConversation(id: string): Promise<ConversationDetail | null> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.conversations[":id"].$get({ param: { id } }))).data;
  } catch (error) {
    if (isApiError(error) && (error.status === 404 || error.status === 422)) return null;
    throw error;
  }
}

export async function loadMessages(id: string): Promise<MessagesPage> {
  const client = await sessionApi();
  return unwrap(client.conversations[":id"].messages.$get({ param: { id }, query: { limit: "30" } }));
}

export async function loadNotifications(cursor: string | null): Promise<NotificationsPage> {
  const client = await sessionApi();
  const query: Record<string, string> = { limit: "30" };
  if (cursor) query.cursor = cursor;
  return unwrap(client.notifications.$get({ query }));
}

export async function loadUnreadNotificationCount(): Promise<number> {
  const client = await sessionApi();
  return (await unwrap(client.notifications["unread-count"].$get())).data.unread;
}

export async function loadBlockedUsers(): Promise<BlockedUser[]> {
  const client = await sessionApi();
  return (await unwrap(client.users.me.blocks.$get())).data;
}

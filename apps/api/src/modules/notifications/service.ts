import { toWibIso, toWibIsoOrNull } from "@preloved/shared";
import { appLink } from "../../lib/app-url";
import { queueAdminAlert } from "../../lib/email/service";
import { publishEvent } from "../../lib/events/hub";
import { logger } from "../../lib/logger";
import { decodeCursor, encodeCursor } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import * as repository from "./repository";
import type { MarkReadBody, Notification } from "./schemas";

export type NotifyInput = {
  userId: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

type NotificationCursor = { t: string; i: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function presentNotification(row: repository.NotificationRow): Notification {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    data: row.data ?? {},
    read_at: toWibIsoOrNull(row.readAt),
    created_at: toWibIso(row.createdAt),
  };
}

export async function deliverNotifications(items: NotifyInput[]): Promise<void> {
  if (items.length === 0) return;
  const rows = await repository.insertNotifications(
    items.map((item) => ({
      userId: item.userId,
      type: item.type.slice(0, 50),
      title: item.title.slice(0, 120),
      body: item.body.slice(0, 300),
      data: item.data ?? {},
    })),
  );
  for (const row of rows) {
    publishEvent([row.userId], "notification.created", presentNotification(row));
  }
}

export async function deliverAdminAlert(subject: string, body: string, path: string): Promise<void> {
  const adminIds = await repository.activeAdminIds();
  await deliverNotifications(
    adminIds.map((userId) => ({ userId, type: "admin_alert", title: subject, body, data: { url: path } })),
  );
  await queueAdminAlert(subject, body, appLink(path));
}

export async function notify(items: NotifyInput[]): Promise<void> {
  try {
    await deliverNotifications(items);
  } catch (error) {
    logger.error("notification_failed", {
      types: items.map((item) => item.type),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function alertAdmins(subject: string, body: string, path: string): Promise<void> {
  try {
    await deliverAdminAlert(subject, body, path);
  } catch (error) {
    logger.error("admin_alert_failed", {
      subject,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function listNotifications(
  userId: string,
  cursor: string | undefined,
  limit: number,
): Promise<{ data: Notification[]; meta: { next_cursor: string | null; limit: number } }> {
  const decoded = decodeCursor<NotificationCursor>(cursor);
  const after =
    decoded &&
    typeof decoded.i === "string" &&
    UUID_PATTERN.test(decoded.i) &&
    typeof decoded.t === "string" &&
    !Number.isNaN(Date.parse(decoded.t))
      ? { createdAt: decoded.t, id: decoded.i }
      : null;
  const rows = await repository.listNotifications(userId, after, limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last ? encodeCursor({ t: last.createdAt.toISOString(), i: last.id }) : null;
  return { data: page.map(presentNotification), meta: { next_cursor: nextCursor, limit } };
}

export async function unreadCount(userId: string): Promise<{ unread: number }> {
  return { unread: await repository.countUnread(userId) };
}

export async function markRead(
  userId: string,
  body: MarkReadBody,
): Promise<{ updated: number; unread: number }> {
  const updated = await repository.markRead(userId, body.all ? null : (body.ids ?? []), now());
  return { updated, unread: await repository.countUnread(userId) };
}

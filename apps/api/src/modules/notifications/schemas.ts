import { z } from "@hono/zod-openapi";

export const NotificationSchema = z
  .object({
    id: z.uuid(),
    type: z.string(),
    title: z.string(),
    body: z.string(),
    data: z.record(z.string(), z.unknown()),
    read_at: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("Notification");

export const UnreadCountSchema = z.object({ unread: z.number().int() }).openapi("UnreadCount");

export const MarkReadBodySchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(100).optional(),
    all: z.literal(true).optional(),
  })
  .refine((body) => Boolean(body.ids) !== Boolean(body.all), {
    error: "Isi salah satu: ids atau all.",
    path: ["ids"],
  })
  .openapi("MarkNotificationsRead");

export const MarkReadResultSchema = z.object({ updated: z.number().int(), unread: z.number().int() });

export type Notification = z.infer<typeof NotificationSchema>;
export type MarkReadBody = z.infer<typeof MarkReadBodySchema>;

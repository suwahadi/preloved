import { createRoute, z } from "@hono/zod-openapi";
import { streamSSE } from "hono/streaming";
import { AppError } from "../../lib/errors";
import { eventHub, type SseEvent } from "../../lib/events/hub";
import { cookieAuth, createRouter, errorResponses } from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";

const HEARTBEAT_MS = 25_000;
const MAX_CONNECTIONS_PER_USER = 5;
const RETRY_MS = 5_000;

export const eventRoutes = createRouter().openapi(
  createRoute({
    method: "get",
    path: "/events/stream",
    tags: ["Events"],
    security: cookieAuth,
    middleware: [requireUser] as const,
    description:
      "Server-Sent Events. Event: message.created, message.read, offer.updated, notification.created, order.updated, conversation.updated. Event `ready` dikirim saat terhubung; jika `resync` bernilai true, muat ulang data lewat REST.",
    responses: {
      200: {
        description: "Stream SSE",
        content: { "text/event-stream": { schema: z.string() } },
      },
      ...errorResponses,
    },
  }),
  async (c) => {
    const userId = c.var.user.id;
    const hub = eventHub();
    if (hub.connectionCount(userId) >= MAX_CONNECTIONS_PER_USER) {
      throw new AppError("RATE_LIMITED", 429);
    }
    const lastEventId = c.req.header("last-event-id") ?? c.req.query("last_event_id");
    c.header("X-Accel-Buffering", "no");
    return streamSSE(c, async (stream) => {
      const queue: SseEvent[] = [];
      let wake: (() => void) | null = null;
      const unsubscribe = hub.subscribe(userId, (event) => {
        queue.push(event);
        wake?.();
      });
      stream.onAbort(() => {
        unsubscribe();
        wake?.();
      });
      const replay = hub.replay(userId, lastEventId);
      await stream.writeSSE({
        event: "ready",
        data: JSON.stringify({ resync: !replay.complete }),
        retry: RETRY_MS,
      });
      queue.unshift(...replay.events.filter((event) => !queue.some((queued) => queued.id === event.id)));
      try {
        while (!stream.aborted && !stream.closed) {
          while (queue.length > 0) {
            const event = queue.shift();
            if (!event) break;
            await stream.writeSSE({ id: event.id, event: event.type, data: JSON.stringify(event.data) });
          }
          const signal = await Promise.race([
            new Promise<"event">((resolve) => {
              wake = () => resolve("event");
            }),
            stream.sleep(HEARTBEAT_MS).then(() => "heartbeat" as const),
          ]);
          wake = null;
          if (signal === "heartbeat" && !stream.aborted) await stream.write(": ping\n\n");
        }
      } finally {
        unsubscribe();
      }
    });
  },
);

import type { InferResponseType } from "hono/client";
import type { Api } from "./client";

export type InboxPage = InferResponseType<Api["conversations"]["$get"], 200>;
export type ConversationSummary = InboxPage["data"][number];
export type ConversationDetail = InferResponseType<Api["conversations"][":id"]["$get"], 200>["data"];
export type MessagesPage = InferResponseType<Api["conversations"][":id"]["messages"]["$get"], 200>;
export type ChatMessage = MessagesPage["data"][number];
export type Offer = NonNullable<ConversationDetail["active_offer"]>;
export type NotificationsPage = InferResponseType<Api["notifications"]["$get"], 200>;
export type AppNotification = NotificationsPage["data"][number];
export type BlockedUser = InferResponseType<Api["users"]["me"]["blocks"]["$get"], 200>["data"][number];
export type ReportTargetType = "product" | "user" | "message" | "review";

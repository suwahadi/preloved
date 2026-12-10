import { z } from "@hono/zod-openapi";
import { messageTypes, offerStatuses } from "@preloved/shared";

export const ConversationRoleSchema = z.enum(["buying", "selling"]);

export const OfferSchema = z
  .object({
    id: z.uuid(),
    conversation_id: z.uuid(),
    product_id: z.uuid(),
    offered_by: z.uuid(),
    offered_by_role: z.enum(["buyer", "seller"]),
    parent_offer_id: z.uuid().nullable(),
    counter_round: z.number().int(),
    amount: z.number().int(),
    status: z.enum(offerStatuses),
    expires_at: z.string(),
    responded_at: z.string().nullable(),
    created_at: z.string(),
    can_respond: z.boolean(),
    can_counter: z.boolean(),
  })
  .openapi("Offer");

export const MessageAttachmentSchema = z
  .object({
    media_id: z.uuid(),
    position: z.number().int(),
    width: z.number().int(),
    height: z.number().int(),
    thumb_url: z.string(),
    medium_url: z.string(),
    large_url: z.string(),
  })
  .openapi("MessageAttachment");

export const MessageSchema = z
  .object({
    id: z.uuid(),
    conversation_id: z.uuid(),
    sender_id: z.uuid().nullable(),
    type: z.enum(messageTypes),
    body: z.string().nullable(),
    offer: OfferSchema.nullable(),
    attachments: z.array(MessageAttachmentSchema),
    created_at: z.string(),
  })
  .openapi("Message");

export const ConversationPartySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    username: z.string().nullable(),
    avatar_url: z.string().nullable(),
  })
  .openapi("ConversationParty");

export const ConversationProductSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    price: z.number().int(),
    status: z.string(),
    thumb_url: z.string().nullable(),
  })
  .openapi("ConversationProduct");

export const ConversationSummarySchema = z
  .object({
    id: z.uuid(),
    role: ConversationRoleSchema,
    product: ConversationProductSchema,
    counterpart: ConversationPartySchema,
    last_message_at: z.string().nullable(),
    last_message_preview: z.string().nullable(),
    unread_count: z.number().int(),
  })
  .openapi("ConversationSummary");

export const ConversationDetailSchema = ConversationSummarySchema.extend({
  active_offer: OfferSchema.nullable(),
  counterpart_last_read_at: z.string().nullable(),
  can_send: z.boolean(),
  closed_reason: z.enum(["blocked", "sold_long_ago", "user_inactive"]).nullable(),
  blocked_by_me: z.boolean(),
  offer_rules: z.object({
    negotiable: z.boolean(),
    can_offer: z.boolean(),
    min_amount: z.number().int(),
    max_amount: z.number().int(),
    max_counter_rounds: z.number().int(),
  }),
}).openapi("ConversationDetail");

export const InboxQuerySchema = z.object({
  role: ConversationRoleSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const CreateConversationBodySchema = z.object({ product_id: z.uuid() }).openapi("CreateConversation");

export const OrderConversationBodySchema = z
  .object({ order_number: z.string().min(1).max(40) })
  .openapi("OrderConversation");

export const SendTextBodySchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, { error: "Pesan tidak boleh kosong." })
      .max(2000, { error: "Pesan maksimal 2.000 karakter." }),
  })
  .openapi("SendTextMessage");

export const UnreadConversationsSchema = z.object({ conversations: z.number().int() });

export const ReadStateSchema = z.object({ conversation_id: z.uuid(), read_at: z.string() });

export type Offer = z.infer<typeof OfferSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type MessageAttachment = z.infer<typeof MessageAttachmentSchema>;
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;
export type ConversationDetail = z.infer<typeof ConversationDetailSchema>;
export type InboxQuery = z.infer<typeof InboxQuerySchema>;

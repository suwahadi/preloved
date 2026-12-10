import { z } from "@hono/zod-openapi";
import {
  courierCodes,
  disputeReasons,
  disputeResolutions,
  disputeSenderRoles,
  disputeStatuses,
  orderStatuses,
} from "@preloved/shared";
import { PaginationQuerySchema, uploadFileField } from "../../lib/openapi";
import { MessageAttachmentSchema, MessageSchema } from "../chat/schemas";
import { TRACKING_NUMBER_PATTERN } from "../orders/rules";

const money = z.number().int();
const timestamp = z.string();

export const OpenDisputeFormSchema = z
  .object({
    reason: z.enum(disputeReasons, { error: "Pilih alasan komplain." }),
    description: z
      .string()
      .trim()
      .min(20, { error: "Deskripsi minimal 20 karakter." })
      .max(2000, { error: "Deskripsi maksimal 2.000 karakter." }),
    file: uploadFileField.optional(),
  })
  .openapi("OpenDisputeForm");

export const DisputeMessageFormSchema = z
  .object({
    body: z.string().trim().max(2000, { error: "Pesan maksimal 2.000 karakter." }).optional(),
    file: uploadFileField.optional(),
  })
  .openapi("DisputeMessageForm");

export const ReturnShipmentBodySchema = z
  .object({
    courier_code: z.enum(courierCodes),
    courier_name: z.string().trim().max(60).optional(),
    tracking_number: z
      .string()
      .trim()
      .regex(TRACKING_NUMBER_PATTERN, { error: "Nomor resi 5–40 karakter huruf atau angka." }),
  })
  .refine((body) => body.courier_code !== "other" || (body.courier_name?.length ?? 0) >= 2, {
    error: "Isi nama kurir.",
    path: ["courier_name"],
  })
  .openapi("ReturnShipmentBody");

export const ResolveDisputeBodySchema = z
  .object({
    resolution: z.enum(disputeResolutions),
    refund_amount: z.number().int().positive().optional(),
    note: z.string().trim().min(10, { error: "Catatan keputusan minimal 10 karakter." }).max(2000),
  })
  .openapi("ResolveDisputeBody");

const PartySchema = z.object({ id: z.uuid(), name: z.string(), username: z.string().nullable() });

export const DisputeMessageSchema = z
  .object({
    id: z.uuid(),
    sender_role: z.enum(disputeSenderRoles),
    sender_name: z.string(),
    body: z.string(),
    attachments: z.array(MessageAttachmentSchema),
    created_at: timestamp,
  })
  .openapi("DisputeMessage");

export const DisputeDetailSchema = z
  .object({
    id: z.uuid(),
    viewer_role: z.enum(disputeSenderRoles),
    order: z.object({
      id: z.uuid(),
      order_number: z.string(),
      status: z.enum(orderStatuses),
      status_label: z.string(),
      product_title: z.string(),
      item_price: money,
      shipping_cost: money,
      total_amount: money,
      tracking_number: z.string().nullable(),
      courier_label: z.string().nullable(),
    }),
    buyer: PartySchema,
    seller: PartySchema,
    reason: z.enum(disputeReasons),
    reason_label: z.string(),
    description: z.string(),
    status: z.enum(disputeStatuses),
    status_label: z.string(),
    seller_response_due_at: timestamp,
    seller_responded_at: timestamp.nullable(),
    resolution: z.enum(disputeResolutions).nullable(),
    resolution_label: z.string().nullable(),
    refund_amount: money.nullable(),
    resolution_note: z.string().nullable(),
    resolved_at: timestamp.nullable(),
    return_shipment: z
      .object({
        courier_label: z.string().nullable(),
        tracking_number: z.string().nullable(),
        ship_due_at: timestamp.nullable(),
        shipped_at: timestamp.nullable(),
        confirm_due_at: timestamp.nullable(),
        received_at: timestamp.nullable(),
      })
      .nullable(),
    messages: z.array(DisputeMessageSchema),
    actions: z.object({
      message: z.boolean(),
      withdraw: z.boolean(),
      return_shipment: z.boolean(),
      return_received: z.boolean(),
      resolve: z.boolean(),
    }),
    created_at: timestamp,
  })
  .openapi("DisputeDetail");

export const AdminDisputeDetailSchema = DisputeDetailSchema.extend({
  chat: z.array(MessageSchema),
  partial_refund_max: money,
  platform_fee_amount: money,
}).openapi("AdminDisputeDetail");

export const AdminDisputeSummarySchema = z
  .object({
    id: z.uuid(),
    order_number: z.string(),
    product_title: z.string(),
    total_amount: money,
    reason: z.enum(disputeReasons),
    reason_label: z.string(),
    status: z.enum(disputeStatuses),
    status_label: z.string(),
    buyer: PartySchema,
    seller: PartySchema,
    seller_response_due_at: timestamp,
    seller_responded_at: timestamp.nullable(),
    created_at: timestamp,
  })
  .openapi("AdminDisputeSummary");

export const AdminDisputesQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(disputeStatuses).optional(),
});

export type OpenDisputeForm = z.infer<typeof OpenDisputeFormSchema>;
export type ReturnShipmentBody = z.infer<typeof ReturnShipmentBodySchema>;
export type ResolveDisputeBody = z.infer<typeof ResolveDisputeBodySchema>;
export type DisputeMessage = z.infer<typeof DisputeMessageSchema>;
export type DisputeDetail = z.infer<typeof DisputeDetailSchema>;
export type AdminDisputeDetail = z.infer<typeof AdminDisputeDetailSchema>;
export type AdminDisputeSummary = z.infer<typeof AdminDisputeSummarySchema>;
export type AdminDisputesQuery = z.infer<typeof AdminDisputesQuerySchema>;

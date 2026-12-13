import { z } from "@hono/zod-openapi";
import {
  courierCodes,
  disputeStatuses,
  ledgerDirections,
  ledgerEntryTypes,
  orderActorTypes,
  orderStatuses,
  orderStatusGroups,
  reviewStatuses,
  sellerCancelReasons,
  walletBuckets,
} from "@preloved/shared";
import { ProductThumbnailSchema } from "../products/schemas";
import { invoicePaymentStates, ORDER_NUMBER_PATTERN, TRACKING_NUMBER_PATTERN } from "./rules";

const money = z.number().int();
const timestamp = z.string();

export const OrderNumberParamSchema = z.object({
  orderNumber: z.string().regex(ORDER_NUMBER_PATTERN, "Nomor pesanan tidak valid."),
});

export const CheckoutBodySchema = z
  .object({
    product_id: z.uuid(),
    offer_id: z.uuid().nullable().optional(),
    address_id: z.uuid(),
  })
  .openapi("CheckoutBody");

export const CheckoutPreviewQuerySchema = z.object({
  product_id: z.uuid(),
  offer_id: z.uuid().optional(),
});

const OrderPartySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  username: z.string().nullable(),
});

const OrderProductSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  condition: z.string(),
  size: z.string(),
  brand: z.string(),
  category: z.string(),
  compare_price: money.nullable(),
  thumbnail: ProductThumbnailSchema.nullable(),
});

export const CheckoutPreviewSchema = z
  .object({
    product: OrderProductSchema,
    seller: OrderPartySchema.extend({ city: z.string().nullable() }),
    offer: z.object({ id: z.uuid(), amount: money, expires_at: timestamp }).nullable(),
    item_price: money,
    shipping_cost: money,
    total_amount: money,
    payment_expiry_minutes: z.number().int(),
  })
  .openapi("CheckoutPreview");

export const AddressSnapshotSchema = z.object({
  label: z.string(),
  recipient_name: z.string(),
  phone: z.string(),
  province_code: z.string(),
  province_name: z.string(),
  city_code: z.string(),
  city_name: z.string(),
  district: z.string(),
  postal_code: z.string(),
  full_address: z.string(),
});

export const OrderSummarySchema = z
  .object({
    id: z.uuid(),
    order_number: z.string(),
    status: z.enum(orderStatuses),
    status_label: z.string(),
    role: z.enum(["buying", "selling"]),
    product: OrderProductSchema,
    counterpart: OrderPartySchema,
    item_price: money,
    shipping_cost: money,
    total_amount: money,
    needs_action: z.boolean(),
    created_at: timestamp,
    updated_at: timestamp,
  })
  .openapi("OrderSummary");

export const OrderEventSchema = z.object({
  from_status: z.enum(orderStatuses).nullable(),
  to_status: z.enum(orderStatuses),
  label: z.string(),
  actor_type: z.enum(orderActorTypes),
  created_at: timestamp,
});

export const OrderDetailSchema = OrderSummarySchema.extend({
  buyer: OrderPartySchema.extend({ avatar_url: z.string().nullable() }),
  seller: OrderPartySchema.extend({ avatar_url: z.string().nullable() }),
  offer_id: z.uuid().nullable(),
  shipping_address: AddressSnapshotSchema.nullable(),
  origin_city: z.string().nullable(),
  platform_fee_amount: money.nullable(),
  seller_net_amount: money.nullable(),
  courier_code: z.enum(courierCodes).nullable(),
  courier_label: z.string().nullable(),
  tracking_number: z.string().nullable(),
  cancel_reason: z.string().nullable(),
  cancel_reason_label: z.string().nullable(),
  cancel_note: z.string().nullable(),
  payment_expires_at: timestamp,
  paid_at: timestamp.nullable(),
  shipped_at: timestamp.nullable(),
  completed_at: timestamp.nullable(),
  cancelled_at: timestamp.nullable(),
  ship_deadline_at: timestamp.nullable(),
  auto_complete_at: timestamp.nullable(),
  payment: z
    .object({
      snap_token: z.string().nullable(),
      redirect_url: z.string().nullable(),
      payment_type: z.string().nullable(),
      transaction_status: z.string().nullable(),
    })
    .nullable(),
  actions: z.object({
    pay: z.boolean(),
    cancel: z.boolean(),
    ship: z.boolean(),
    edit_tracking: z.boolean(),
    confirm: z.boolean(),
    invoice: z.boolean(),
    dispute: z.boolean(),
    review: z.boolean(),
  }),
  refunded_at: timestamp.nullable(),
  dispute: z
    .object({
      id: z.uuid(),
      status: z.enum(disputeStatuses),
      status_label: z.string(),
      refund_amount: money.nullable(),
    })
    .nullable(),
  review: z
    .object({
      rating: z.number().int(),
      comment: z.string().nullable(),
      status: z.enum(reviewStatuses),
      created_at: timestamp,
    })
    .nullable(),
  review_deadline_at: timestamp.nullable(),
  events: z.array(OrderEventSchema),
}).openapi("OrderDetail");

export const CheckoutResultSchema = z
  .object({
    order: OrderDetailSchema,
    snap_token: z.string().nullable(),
    redirect_url: z.string().nullable(),
  })
  .openapi("CheckoutResult");

export const OrdersQuerySchema = z.object({
  role: z.enum(["buying", "selling"]).default("buying"),
  status: z.enum(orderStatuses).optional(),
  status_group: z.enum(orderStatusGroups).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const CancelOrderBodySchema = z
  .object({
    reason: z.enum(sellerCancelReasons).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((body) => body.reason !== "other" || (body.note?.length ?? 0) >= 5, {
    error: "Tulis catatan minimal 5 karakter.",
    path: ["note"],
  })
  .openapi("CancelOrderBody");

const trackingNumber = z
  .string()
  .trim()
  .regex(TRACKING_NUMBER_PATTERN, "Nomor resi 5–40 karakter huruf atau angka.");

export const ShipOrderBodySchema = z
  .object({
    courier_code: z.enum(courierCodes),
    courier_name: z.string().trim().max(60).optional(),
    tracking_number: trackingNumber,
  })
  .refine((body) => body.courier_code !== "other" || (body.courier_name?.length ?? 0) >= 2, {
    error: "Isi nama kurir.",
    path: ["courier_name"],
  })
  .openapi("ShipOrderBody");

export const TrackingBodySchema = z.object({ tracking_number: trackingNumber }).openapi("TrackingBody");

export const InvoiceSchema = z
  .object({
    order_number: z.string(),
    status: z.enum(orderStatuses),
    payment_state: z.enum(invoicePaymentStates),
    created_at: timestamp,
    paid_at: timestamp.nullable(),
    payment_expires_at: timestamp,
    cancelled_at: timestamp.nullable(),
    pay: z.object({ snap_token: z.string(), redirect_url: z.string().nullable() }).nullable(),
    platform: z.object({ name: z.string(), legal_name: z.string(), address: z.string() }),
    buyer: z.object({ name: z.string(), email: z.string() }),
    seller: z.object({ name: z.string(), username: z.string().nullable() }),
    shipping_address: AddressSnapshotSchema,
    product: z.object({ title: z.string(), condition: z.string(), size: z.string(), brand: z.string() }),
    item_price: money,
    shipping_cost: money,
    total_amount: money,
    payment_type: z.string().nullable(),
  })
  .openapi("Invoice");

export const WebhookResultSchema = z.object({ received: z.boolean(), result: z.string() });

export const AdminOrdersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(orderStatuses).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const AdminPartySchema = OrderPartySchema.extend({ email: z.string() });

export const AdminOrderSummarySchema = z
  .object({
    id: z.uuid(),
    order_number: z.string(),
    status: z.enum(orderStatuses),
    status_label: z.string(),
    product: OrderProductSchema,
    buyer: AdminPartySchema,
    seller: AdminPartySchema,
    item_price: money,
    shipping_cost: money,
    total_amount: money,
    platform_fee_amount: money,
    dispute_status: z.enum(disputeStatuses).nullable(),
    created_at: timestamp,
    updated_at: timestamp,
  })
  .openapi("AdminOrderSummary");

export const AdminOrderLedgerEntrySchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  user_name: z.string(),
  bucket: z.enum(walletBuckets),
  direction: z.enum(ledgerDirections),
  amount: money,
  balance_after: money,
  entry_type: z.enum(ledgerEntryTypes),
  description: z.string(),
  created_at: timestamp,
});

export const AdminOrderDetailSchema = OrderDetailSchema.extend({
  buyer: AdminPartySchema.extend({ avatar_url: z.string().nullable() }),
  seller: AdminPartySchema.extend({ avatar_url: z.string().nullable() }),
  payment_info: z
    .object({ payment_type: z.string().nullable(), transaction_status: z.string().nullable() })
    .nullable(),
  ledger: z.array(AdminOrderLedgerEntrySchema),
}).openapi("AdminOrderDetail");

export type AdminOrdersQuery = z.infer<typeof AdminOrdersQuerySchema>;
export type AdminOrderSummary = z.infer<typeof AdminOrderSummarySchema>;
export type AdminOrderDetail = z.infer<typeof AdminOrderDetailSchema>;

export type CheckoutBody = z.infer<typeof CheckoutBodySchema>;
export type CheckoutPreview = z.infer<typeof CheckoutPreviewSchema>;
export type OrderSummary = z.infer<typeof OrderSummarySchema>;
export type OrderDetail = z.infer<typeof OrderDetailSchema>;
export type CheckoutResult = z.infer<typeof CheckoutResultSchema>;
export type OrdersQuery = z.infer<typeof OrdersQuerySchema>;
export type CancelOrderBody = z.infer<typeof CancelOrderBodySchema>;
export type ShipOrderBody = z.infer<typeof ShipOrderBodySchema>;
export type Invoice = z.infer<typeof InvoiceSchema>;
export type AddressSnapshotOut = z.infer<typeof AddressSnapshotSchema>;

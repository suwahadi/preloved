import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { priceOffers } from "./chat";
import { createdAt, id, money, timestamptz, updatedAt } from "./columns";
import { orderActorTypeEnum, orderStatusEnum } from "./enums";
import { products } from "./products";

export type ProductSnapshot = {
  title: string;
  slug: string;
  media_id: string | null;
  condition: string;
  size: string;
  brand: string;
  category: string;
  compare_price?: number | null;
};

export type AddressSnapshot = {
  label: string;
  recipient_name: string;
  phone: string;
  province_code: string;
  province_name: string;
  city_code: string;
  city_name: string;
  district: string;
  postal_code: string;
  full_address: string;
};

export type OriginCitySnapshot = {
  city_code: string | null;
  city_name: string | null;
  province_code: string | null;
  province_name: string | null;
};

export const orders = pgTable(
  "orders",
  {
    id: id(),
    orderNumber: varchar("order_number", { length: 20 }).notNull(),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    offerId: uuid("offer_id").references(() => priceOffers.id, { onDelete: "restrict" }),
    productSnapshot: jsonb("product_snapshot").$type<ProductSnapshot>().notNull(),
    shippingAddressSnapshot: jsonb("shipping_address_snapshot").$type<AddressSnapshot>().notNull(),
    originCitySnapshot: jsonb("origin_city_snapshot").$type<OriginCitySnapshot>().notNull(),
    itemPrice: money("item_price").notNull(),
    shippingCost: money("shipping_cost").notNull(),
    totalAmount: money("total_amount").notNull(),
    platformFeePercent: numeric("platform_fee_percent", { precision: 5, scale: 2 }).notNull(),
    platformFeeFlatIdr: money("platform_fee_flat_idr").notNull(),
    platformFeeMaxIdr: money("platform_fee_max_idr"),
    platformFeeAmount: money("platform_fee_amount").notNull(),
    sellerNetAmount: money("seller_net_amount").notNull(),
    taxAmount: money("tax_amount").notNull().default(0),
    status: orderStatusEnum("status").notNull().default("pending_payment"),
    courierCode: varchar("courier_code", { length: 20 }),
    courierName: varchar("courier_name", { length: 60 }),
    trackingNumber: varchar("tracking_number", { length: 40 }),
    trackingEditedAt: timestamptz("tracking_edited_at"),
    cancelReason: varchar("cancel_reason", { length: 40 }),
    cancelNote: text("cancel_note"),
    paymentExpiresAt: timestamptz("payment_expires_at").notNull(),
    paidAt: timestamptz("paid_at"),
    shippedAt: timestamptz("shipped_at"),
    completedAt: timestamptz("completed_at"),
    cancelledAt: timestamptz("cancelled_at"),
    refundedAt: timestamptz("refunded_at"),
    autoCompleteAt: timestamptz("auto_complete_at"),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("orders_order_number_unique").on(table.orderNumber),
    uniqueIndex("orders_buyer_idempotency_unique").on(table.buyerId, table.idempotencyKey),
    index("orders_buyer_created_idx").on(table.buyerId, table.createdAt.desc()),
    index("orders_seller_created_idx").on(table.sellerId, table.createdAt.desc()),
    index("orders_status_auto_complete_idx").on(table.status, table.autoCompleteAt),
    index("orders_status_payment_expires_idx").on(table.status, table.paymentExpiresAt),
    index("orders_product_idx").on(table.productId),
    check("orders_total_consistent", sql`${table.totalAmount} = ${table.itemPrice} + ${table.shippingCost}`),
    check(
      "orders_net_consistent",
      sql`${table.sellerNetAmount} = ${table.totalAmount} - ${table.platformFeeAmount}`,
    ),
    check("orders_fee_nonneg", sql`${table.platformFeeAmount} >= 0`),
  ],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    fromStatus: orderStatusEnum("from_status"),
    toStatus: orderStatusEnum("to_status").notNull(),
    actorType: orderActorTypeEnum("actor_type").notNull(),
    actorId: uuid("actor_id"),
    data: jsonb("data").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (table) => [index("order_events_order_created_idx").on(table.orderId, table.createdAt)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 20 }).notNull().default("midtrans"),
    providerOrderId: varchar("provider_order_id", { length: 50 }).notNull(),
    providerTransactionId: varchar("provider_transaction_id", { length: 100 }),
    snapToken: text("snap_token"),
    snapRedirectUrl: text("snap_redirect_url"),
    paymentType: varchar("payment_type", { length: 40 }),
    transactionStatus: varchar("transaction_status", { length: 40 }),
    fraudStatus: varchar("fraud_status", { length: 20 }),
    grossAmount: money("gross_amount").notNull(),
    paidAt: timestamptz("paid_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("payments_order_unique").on(table.orderId),
    uniqueIndex("payments_provider_order_unique").on(table.providerOrderId),
  ],
);

export const paymentNotifications = pgTable(
  "payment_notifications",
  {
    id: id(),
    providerOrderId: varchar("provider_order_id", { length: 50 }),
    transactionId: varchar("transaction_id", { length: 100 }),
    transactionStatus: varchar("transaction_status", { length: 40 }),
    statusCode: varchar("status_code", { length: 10 }),
    grossAmount: varchar("gross_amount", { length: 40 }),
    signatureValid: boolean("signature_valid").notNull().default(false),
    verifiedByStatusApi: boolean("verified_by_status_api").notNull().default(false),
    processedAt: timestamptz("processed_at"),
    processingResult: varchar("processing_result", { length: 40 }),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>().notNull(),
    receivedAt: timestamptz("received_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("payment_notifications_tx_status_unique").on(table.transactionId, table.transactionStatus),
    index("payment_notifications_order_idx").on(table.providerOrderId),
  ],
);

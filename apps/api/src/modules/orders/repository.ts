import type {
  DisputeStatus,
  LedgerDirection,
  LedgerEntryType,
  OrderActorType,
  OrderStatus,
  ReviewStatus,
  WalletBucket,
} from "@preloved/shared";
import { asc, eq, type SQL, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import { orderEvents, orders, payments, products } from "../../db/schema";
import type { AddressSnapshot, OriginCitySnapshot, ProductSnapshot } from "../../db/schema/orders";

export type OrderRow = typeof orders.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type ProductRow = typeof products.$inferSelect;

export async function lockOrderById(tx: Transaction, orderId: string): Promise<OrderRow | undefined> {
  const [row] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
  return row;
}

export async function lockOrderByNumber(tx: Transaction, orderNumber: string): Promise<OrderRow | undefined> {
  const [row] = await tx
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber))
    .for("update")
    .limit(1);
  return row;
}

export async function lockProduct(tx: Transaction, productId: string): Promise<ProductRow | undefined> {
  const [row] = await tx.select().from(products).where(eq(products.id, productId)).for("update").limit(1);
  return row;
}

export async function findOrderByNumber(orderNumber: string): Promise<OrderRow | undefined> {
  const [row] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  return row;
}

export async function findOrderById(
  orderId: string,
  executor: DbExecutor = db,
): Promise<OrderRow | undefined> {
  const [row] = await executor.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  return row;
}

export async function findPayment(
  orderId: string,
  executor: DbExecutor = db,
): Promise<PaymentRow | undefined> {
  const [row] = await executor.select().from(payments).where(eq(payments.orderId, orderId)).limit(1);
  return row;
}

export async function insertOrderEvent(
  tx: Transaction,
  event: {
    orderId: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    actorType: OrderActorType;
    actorId: string | null;
    data?: Record<string, unknown>;
    at: Date;
  },
): Promise<void> {
  await tx.insert(orderEvents).values({
    orderId: event.orderId,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    actorType: event.actorType,
    actorId: event.actorId,
    data: event.data ?? null,
    createdAt: event.at,
  });
}

export async function listEvents(orderId: string) {
  return db
    .select({
      fromStatus: orderEvents.fromStatus,
      toStatus: orderEvents.toStatus,
      actorType: orderEvents.actorType,
      createdAt: orderEvents.createdAt,
    })
    .from(orderEvents)
    .where(eq(orderEvents.orderId, orderId))
    .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id));
}

export type CheckoutProductRow = {
  id: string;
  seller_id: string;
  status: string;
  title: string;
  slug: string;
  condition: string;
  price: string | number;
  original_price: string | number | null;
  shipping_cost: string | number;
  published_at: string | null;
  size_label: string;
  brand_name: string;
  category_name: string;
  city_code: string | null;
  city_name: string | null;
  city_type: "kabupaten" | "kota" | null;
  province_code: string | null;
  province_name: string | null;
  seller_name: string;
  seller_username: string | null;
  seller_status: string;
  vacation_starts_at: string | null;
  vacation_ends_at: string | null;
  media_id: string | null;
  image_key_prefix: string | null;
  image_width: number | null;
  image_height: number | null;
};

export async function findCheckoutProduct(
  productId: string,
  executor: DbExecutor = db,
): Promise<CheckoutProductRow | undefined> {
  const rows = (await executor.execute(sql`
    select p.id, p.seller_id, p.status, p.title, p.slug, p.condition, p.price, p.original_price, p.shipping_cost,
      p.published_at, s.label as size_label, b.name as brand_name, cat.name as category_name,
      p.city_code, c.name as city_name, c.type as city_type, p.province_code, pr.name as province_name,
      u.name as seller_name, u.username as seller_username, u.status as seller_status,
      u.vacation_starts_at, u.vacation_ends_at,
      img.media_id, img.key_prefix as image_key_prefix, img.width as image_width, img.height as image_height
    from products p
    join users u on u.id = p.seller_id
    join sizes s on s.id = p.size_id
    join brands b on b.id = p.brand_id
    join categories cat on cat.id = p.category_id
    left join cities c on c.code = p.city_code
    left join provinces pr on pr.code = p.province_code
    left join lateral (
      select m.id as media_id, m.key_prefix, m.width, m.height
      from product_images pi
      join media_objects m on m.id = pi.media_id
      where pi.product_id = p.id
      order by pi.position
      limit 1
    ) img on true
    where p.id = ${productId}
  `)) as unknown as CheckoutProductRow[];
  return rows[0];
}

export type OrderViewRow = {
  id: string;
  order_number: string;
  buyer_id: string;
  seller_id: string;
  product_id: string;
  offer_id: string | null;
  product_snapshot: ProductSnapshot;
  shipping_address_snapshot: AddressSnapshot;
  origin_city_snapshot: OriginCitySnapshot;
  item_price: string | number;
  shipping_cost: string | number;
  total_amount: string | number;
  platform_fee_amount: string | number;
  seller_net_amount: string | number;
  status: OrderStatus;
  courier_code: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  tracking_edited_at: string | null;
  cancel_reason: string | null;
  cancel_note: string | null;
  payment_expires_at: string;
  paid_at: string | null;
  shipped_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  auto_complete_at: string | null;
  created_at: string;
  updated_at: string;
  buyer_name: string;
  buyer_username: string | null;
  buyer_email: string;
  seller_name: string;
  seller_username: string | null;
  seller_email: string;
  seller_avatar_media_id: string | null;
  buyer_avatar_media_id: string | null;
  snap_token: string | null;
  snap_redirect_url: string | null;
  payment_type: string | null;
  transaction_status: string | null;
  image_key_prefix: string | null;
  image_width: number | null;
  image_height: number | null;
  refunded_at: string | null;
  dispute_id: string | null;
  dispute_status: DisputeStatus | null;
  dispute_refund_amount: string | null;
  review_rating: number | null;
  review_comment: string | null;
  review_status: ReviewStatus | null;
  review_created_at: string | null;
};

const orderViewSelect = sql`
  select o.id, o.order_number, o.buyer_id, o.seller_id, o.product_id, o.offer_id, o.product_snapshot,
    o.shipping_address_snapshot, o.origin_city_snapshot, o.item_price, o.shipping_cost, o.total_amount,
    o.platform_fee_amount, o.seller_net_amount, o.status, o.courier_code, o.courier_name,
    o.tracking_number, o.tracking_edited_at, o.cancel_reason, o.cancel_note, o.payment_expires_at,
    o.paid_at, o.shipped_at, o.completed_at, o.cancelled_at, o.auto_complete_at, o.created_at, o.updated_at,
    b.name as buyer_name, b.username as buyer_username, b.email as buyer_email,
    s.name as seller_name, s.username as seller_username, s.email as seller_email,
    s.avatar_media_id as seller_avatar_media_id, b.avatar_media_id as buyer_avatar_media_id, pay.snap_token, pay.snap_redirect_url, pay.payment_type, pay.transaction_status,
    m.key_prefix as image_key_prefix, m.width as image_width, m.height as image_height,
    o.refunded_at, d.id as dispute_id, d.status as dispute_status, d.refund_amount as dispute_refund_amount,
    r.rating as review_rating, r.comment as review_comment, r.status as review_status,
    r.created_at as review_created_at
  from orders o
  join users b on b.id = o.buyer_id
  join users s on s.id = o.seller_id
  left join payments pay on pay.order_id = o.id
  left join media_objects m on m.id = nullif(o.product_snapshot->>'media_id', '')::uuid
  left join disputes d on d.order_id = o.id
  left join reviews r on r.order_id = o.id
`;

export async function findOrderView(orderNumber: string): Promise<OrderViewRow | undefined> {
  const rows = (await db.execute(
    sql`${orderViewSelect} where o.order_number = ${orderNumber}`,
  )) as unknown as OrderViewRow[];
  return rows[0];
}

export async function listOrderViews(
  userId: string,
  role: "buying" | "selling",
  statuses: readonly OrderStatus[],
  page: number,
  limit: number,
): Promise<{ rows: OrderViewRow[]; total: number }> {
  const owner = role === "buying" ? sql`o.buyer_id = ${userId}` : sql`o.seller_id = ${userId}`;
  const statusFilter =
    statuses.length > 0
      ? sql`and o.status in (${sql.join(
          statuses.map((status) => sql`${status}`),
          sql`, `,
        )})`
      : sql``;
  const rows = (await db.execute(sql`
    ${orderViewSelect}
    where ${owner} ${statusFilter}
    order by o.created_at desc, o.id desc
    limit ${limit} offset ${(page - 1) * limit}
  `)) as unknown as OrderViewRow[];
  const totals = (await db.execute(sql`
    select count(*)::int as total from orders o where ${owner} ${statusFilter}
  `)) as unknown as Array<{ total: number }>;
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function listAdminOrderViews(filters: {
  q?: string | undefined;
  status?: OrderStatus | undefined;
  page: number;
  limit: number;
}): Promise<{ rows: OrderViewRow[]; total: number }> {
  const conditions: SQL[] = [sql`true`];
  if (filters.status) conditions.push(sql`o.status = ${filters.status}`);
  if (filters.q) {
    const pattern = `%${filters.q}%`;
    conditions.push(sql`(
      o.order_number = ${filters.q.toUpperCase()}
      or o.tracking_number = ${filters.q}
      or o.product_snapshot->>'title' ilike ${pattern}
      or exists (
        select 1 from users x where x.id in (o.buyer_id, o.seller_id)
          and (x.email ilike ${pattern} or x.username ilike ${pattern})
      )
    )`);
  }
  const where = sql.join(conditions, sql` and `);
  const [rows, totals] = await Promise.all([
    db.execute(sql`
      ${orderViewSelect}
      where ${where}
      order by o.created_at desc, o.id desc
      limit ${filters.limit} offset ${(filters.page - 1) * filters.limit}
    `) as unknown as Promise<OrderViewRow[]>,
    db.execute(sql`select count(*)::int as total from orders o where ${where}`) as unknown as Promise<
      Array<{ total: number }>
    >,
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export type OrderLedgerRow = {
  id: string;
  user_id: string;
  user_name: string;
  bucket: WalletBucket;
  direction: LedgerDirection;
  amount: string;
  balance_after: string;
  entry_type: LedgerEntryType;
  description: string;
  created_at: string;
};

export async function listOrderLedger(orderId: string): Promise<OrderLedgerRow[]> {
  return (await db.execute(sql`
    select e.id, e.user_id, u.name as user_name, e.bucket, e.direction, e.amount, e.balance_after,
      e.entry_type, e.description, e.created_at
    from wallet_ledger_entries e join users u on u.id = e.user_id
    where e.reference_type = 'order' and e.reference_id = ${orderId}
    order by e.created_at, e.id
  `)) as unknown as OrderLedgerRow[];
}

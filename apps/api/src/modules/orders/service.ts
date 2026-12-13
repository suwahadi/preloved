import {
  addMinutes,
  formatCityName,
  orderStatusGroupMembers,
  toWibIso,
  toWibIsoOrNull,
} from "@preloved/shared";
import { and, eq } from "drizzle-orm";
import { getEnv } from "../../config/env";
import { db } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { orders, payments, priceOffers, products } from "../../db/schema";
import type { AddressSnapshot, ProductSnapshot } from "../../db/schema/orders";
import { appLink } from "../../lib/app-url";
import { AppError, fieldError, notFound } from "../../lib/errors";
import { jobs } from "../../lib/jobs/queue";
import { logger } from "../../lib/logger";
import { offsetMeta } from "../../lib/openapi";
import { paymentGateway } from "../../lib/payments/midtrans";
import { enforceRateLimit, HOUR } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import * as addresses from "../addresses/repository";
import * as blocks from "../blocks/repository";
import { sellerOnVacation, thumbnailFor } from "../products/cards";
import { getSettings, type PlatformSettings } from "../settings/service";
import {
  cancelPaid,
  cancelUnpaid,
  completeOrder,
  type Effect,
  effectTransaction,
  markShipped,
  orderPath,
  runEffects,
} from "./lifecycle";
import { refreshPaymentStatus } from "./payments";
import { courierLabel, presentDetail, presentSummary } from "./presenter";
import * as repository from "./repository";
import {
  calculatePlatformFee,
  generateOrderNumber,
  invoicePaymentState,
  TRACKING_EDIT_WINDOW_MS,
} from "./rules";
import type {
  CancelOrderBody,
  CheckoutBody,
  CheckoutPreview,
  CheckoutResult,
  Invoice,
  OrderDetail,
  OrderSummary,
  OrdersQuery,
  ShipOrderBody,
} from "./schemas";

const ORDER_NUMBER_ATTEMPTS = 3;

type AcceptedOffer = { id: string; amount: number; expiresAt: Date };

function assertCheckoutAllowed(product: repository.CheckoutProductRow | undefined, buyerId: string) {
  if (!product?.published_at) throw notFound();
  if (product.seller_id === buyerId) throw new AppError("CANNOT_BUY_OWN_PRODUCT", 422);
  if (product.seller_status !== "active") throw new AppError("SELLER_SUSPENDED", 409);
  if (sellerOnVacation(product.vacation_starts_at, product.vacation_ends_at)) {
    throw new AppError("SELLER_ON_VACATION", 409);
  }
  if (product.status === "reserved") throw new AppError("PRODUCT_RESERVED", 409);
  if (product.status !== "active") throw new AppError("PRODUCT_NOT_AVAILABLE", 409);
  return product;
}

async function findAcceptedOffer(
  offerId: string,
  buyerId: string,
  productId: string,
): Promise<AcceptedOffer> {
  const [offer] = await db.select().from(priceOffers).where(eq(priceOffers.id, offerId)).limit(1);
  if (!offer || offer.buyerId !== buyerId || offer.productId !== productId) throw notFound();
  if (offer.status !== "accepted" || offer.expiresAt.getTime() <= now().getTime()) {
    throw new AppError("OFFER_EXPIRED", 409);
  }
  return { id: offer.id, amount: offer.amount, expiresAt: offer.expiresAt };
}

function comparePrice(product: repository.CheckoutProductRow, itemPrice: number): number | null {
  const reference = Math.max(Number(product.original_price ?? 0), Number(product.price));
  return reference > itemPrice ? reference : null;
}

function productSnapshot(product: repository.CheckoutProductRow, itemPrice: number): ProductSnapshot {
  return {
    title: product.title,
    slug: product.slug,
    media_id: product.media_id,
    condition: product.condition,
    size: product.size_label,
    brand: product.brand_name,
    category: product.category_name,
    compare_price: comparePrice(product, itemPrice),
  };
}

function addressSnapshot(address: addresses.AddressWithLocation): AddressSnapshot {
  return {
    label: address.label,
    recipient_name: address.recipientName,
    phone: address.phone,
    province_code: address.provinceCode,
    province_name: address.provinceName,
    city_code: address.cityCode,
    city_name: formatCityName({ name: address.cityName, type: address.cityType }),
    district: address.district,
    postal_code: address.postalCode,
    full_address: address.fullAddress,
  };
}

function cityLabel(product: repository.CheckoutProductRow): string | null {
  return product.city_name && product.city_type
    ? formatCityName({ name: product.city_name, type: product.city_type })
    : null;
}

export async function checkoutPreview(
  user: SessionUser,
  productId: string,
  offerId: string | undefined,
): Promise<CheckoutPreview> {
  const product = assertCheckoutAllowed(await repository.findCheckoutProduct(productId), user.id);
  if (await blocks.isBlockedBetween(user.id, product.seller_id)) throw new AppError("USER_BLOCKED", 403);
  const offer = offerId ? await findAcceptedOffer(offerId, user.id, product.id) : null;
  const settings = await getSettings();
  const itemPrice = offer ? offer.amount : Number(product.price);
  const shippingCost = Number(product.shipping_cost);
  return {
    product: {
      id: product.id,
      title: product.title,
      slug: product.slug,
      condition: product.condition,
      size: product.size_label,
      brand: product.brand_name,
      category: product.category_name,
      compare_price: comparePrice(product, itemPrice),
      thumbnail: thumbnailFor(product.image_key_prefix, product.image_width, product.image_height),
    },
    seller: {
      id: product.seller_id,
      name: product.seller_name,
      username: product.seller_username,
      city: cityLabel(product),
    },
    offer: offer ? { id: offer.id, amount: offer.amount, expires_at: toWibIso(offer.expiresAt) } : null,
    item_price: itemPrice,
    shipping_cost: shippingCost,
    total_amount: itemPrice + shippingCost,
    payment_expiry_minutes: settings.payment_expiry_minutes,
  };
}

async function loadDetail(orderNumber: string, viewerId: string): Promise<OrderDetail> {
  const row = await repository.findOrderView(orderNumber);
  if (!row || (row.buyer_id !== viewerId && row.seller_id !== viewerId)) throw notFound();
  const [events, settings] = await Promise.all([repository.listEvents(row.id), getSettings()]);
  return presentDetail(row, viewerId, events, {
    shipDeadlineDays: settings.ship_deadline_days,
    reviewWindowDays: settings.review_window_days,
    at: now(),
  });
}

async function existingCheckout(
  buyerId: string,
  idempotencyKey: string,
  productId: string,
): Promise<CheckoutResult | null> {
  const [existing] = await db
    .select({ orderNumber: orders.orderNumber, productId: orders.productId, id: orders.id })
    .from(orders)
    .where(and(eq(orders.buyerId, buyerId), eq(orders.idempotencyKey, idempotencyKey)))
    .limit(1);
  if (!existing) return null;
  if (existing.productId !== productId) throw new AppError("IDEMPOTENCY_CONFLICT", 409);
  const payment = await repository.findPayment(existing.id);
  return {
    order: await loadDetail(existing.orderNumber, buyerId),
    snap_token: payment?.snapToken ?? null,
    redirect_url: payment?.snapRedirectUrl ?? null,
  };
}

async function insertOrder(
  user: SessionUser,
  body: CheckoutBody,
  idempotencyKey: string,
  address: addresses.AddressWithLocation,
  settings: PlatformSettings,
): Promise<repository.OrderRow> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.transaction(async (tx) => {
        const locked = await repository.lockProduct(tx, body.product_id);
        if (!locked) throw notFound();
        const product = assertCheckoutAllowed(await repository.findCheckoutProduct(locked.id, tx), user.id);
        let offer: AcceptedOffer | null = null;
        if (body.offer_id) {
          const [row] = await tx
            .select()
            .from(priceOffers)
            .where(eq(priceOffers.id, body.offer_id))
            .for("update")
            .limit(1);
          if (!row || row.buyerId !== user.id || row.productId !== product.id) throw notFound();
          if (row.status !== "accepted" || row.expiresAt.getTime() <= now().getTime()) {
            throw new AppError("OFFER_EXPIRED", 409);
          }
          offer = { id: row.id, amount: row.amount, expiresAt: row.expiresAt };
        }
        const at = now();
        const itemPrice = offer ? offer.amount : locked.price;
        const shippingCost = locked.shippingCost;
        const totalAmount = itemPrice + shippingCost;
        const fee = calculatePlatformFee(itemPrice, {
          percent: settings.platform_fee_percent,
          flatIdr: settings.platform_fee_flat_idr,
          maxIdr: settings.platform_fee_max_idr,
        });
        const paymentExpiresAt = addMinutes(at, settings.payment_expiry_minutes);
        const orderNumber = generateOrderNumber(at);
        const [order] = await tx
          .insert(orders)
          .values({
            orderNumber,
            buyerId: user.id,
            sellerId: product.seller_id,
            productId: product.id,
            offerId: offer?.id ?? null,
            productSnapshot: productSnapshot(product, itemPrice),
            shippingAddressSnapshot: addressSnapshot(address),
            originCitySnapshot: {
              city_code: product.city_code,
              city_name: cityLabel(product),
              province_code: product.province_code,
              province_name: product.province_name,
            },
            itemPrice,
            shippingCost,
            totalAmount,
            platformFeePercent: settings.platform_fee_percent.toFixed(2),
            platformFeeFlatIdr: settings.platform_fee_flat_idr,
            platformFeeMaxIdr: settings.platform_fee_max_idr,
            platformFeeAmount: fee,
            sellerNetAmount: totalAmount - fee,
            status: "pending_payment",
            paymentExpiresAt,
            idempotencyKey,
            createdAt: at,
            updatedAt: at,
          })
          .returning();
        if (!order) throw new Error("order insert failed");
        await tx.insert(payments).values({
          orderId: order.id,
          provider: "midtrans",
          providerOrderId: orderNumber,
          grossAmount: totalAmount,
          transactionStatus: null,
          createdAt: at,
          updatedAt: at,
        });
        await tx
          .update(products)
          .set({
            status: "reserved",
            reservedUntil: paymentExpiresAt,
            reservedOrderId: order.id,
            updatedAt: at,
          })
          .where(eq(products.id, product.id));
        await repository.insertOrderEvent(tx, {
          orderId: order.id,
          fromStatus: null,
          toStatus: "pending_payment",
          actorType: "buyer",
          actorId: user.id,
          at,
        });
        return order;
      });
    } catch (error) {
      if (isUniqueViolation(error, "orders_order_number_unique") && attempt < ORDER_NUMBER_ATTEMPTS) continue;
      throw error;
    }
  }
}

export async function checkout(
  user: SessionUser,
  body: CheckoutBody,
  idempotencyKey: string,
): Promise<{ status: 200 | 201; result: CheckoutResult }> {
  const replay = await existingCheckout(user.id, idempotencyKey, body.product_id);
  if (replay) return { status: 200, result: replay };
  enforceRateLimit("checkout", user.id, 10, HOUR);
  const address = await addresses.findAddress(user.id, body.address_id);
  if (!address) throw fieldError("address_id", "Pilih alamat pengiriman yang valid.");
  const preview = await repository.findCheckoutProduct(body.product_id);
  const product = assertCheckoutAllowed(preview, user.id);
  if (await blocks.isBlockedBetween(user.id, product.seller_id)) throw new AppError("USER_BLOCKED", 403);
  if (body.offer_id) await findAcceptedOffer(body.offer_id, user.id, product.id);
  const settings = await getSettings();

  let order: repository.OrderRow;
  try {
    order = await insertOrder(user, body, idempotencyKey, address, settings);
  } catch (error) {
    if (isUniqueViolation(error, "orders_buyer_idempotency_unique")) {
      const again = await existingCheckout(user.id, idempotencyKey, body.product_id);
      if (again) return { status: 200, result: again };
    }
    throw error;
  }

  try {
    const snap = await paymentGateway().createSnap({
      orderNumber: order.orderNumber,
      grossAmount: order.totalAmount,
      items: [
        {
          id: order.productId.slice(0, 50),
          name: product.title.slice(0, 50),
          price: order.itemPrice,
          quantity: 1,
        },
        ...(order.shippingCost > 0
          ? [{ id: "shipping", name: "Ongkos kirim", price: order.shippingCost, quantity: 1 }]
          : []),
      ],
      customer: { name: user.name, email: user.email },
      startTime: order.createdAt,
      durationMinutes: settings.payment_expiry_minutes,
      finishUrl: appLink(orderPath(order.orderNumber, "buying")),
    });
    await db
      .update(payments)
      .set({ snapToken: snap.token, snapRedirectUrl: snap.redirectUrl, updatedAt: now() })
      .where(eq(payments.orderId, order.id));
  } catch (error) {
    logger.error("checkout_snap_failed", {
      order_number: order.orderNumber,
      error: error instanceof Error ? error.message : String(error),
    });
    const effects: Effect[] = [];
    await effectTransaction(effects, async (tx) => {
      const locked = await repository.lockOrderById(tx, order.id);
      if (locked?.status !== "pending_payment") return;
      const result = await cancelUnpaid(tx, locked, "payment_failed", { type: "system", id: null });
      effects.push(...result.effects);
    });
    await runEffects(effects);
    throw new AppError("PAYMENT_PROVIDER_ERROR", 502);
  }

  try {
    await jobs().send(
      "order.expire-payment",
      { order_id: order.id },
      { startAfter: order.paymentExpiresAt, singletonKey: `expire-payment-${order.id}` },
    );
  } catch (error) {
    logger.error("order_job_schedule_failed", {
      order_id: order.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  const payment = await repository.findPayment(order.id);
  return {
    status: 201,
    result: {
      order: await loadDetail(order.orderNumber, user.id),
      snap_token: payment?.snapToken ?? null,
      redirect_url: payment?.snapRedirectUrl ?? null,
    },
  };
}

export async function listOrders(
  userId: string,
  query: OrdersQuery,
): Promise<{ data: OrderSummary[]; meta: ReturnType<typeof offsetMeta> }> {
  const group = query.status_group ? orderStatusGroupMembers[query.status_group] : null;
  if (query.status && group && !group.includes(query.status)) {
    return { data: [], meta: offsetMeta(query.page, query.limit, 0) };
  }
  const statuses = query.status ? [query.status] : (group ?? []);
  const { rows, total } = await repository.listOrderViews(
    userId,
    query.role,
    statuses,
    query.page,
    query.limit,
  );
  return {
    data: rows.map((row) => presentSummary(row, userId)),
    meta: offsetMeta(query.page, query.limit, total),
  };
}

export async function getOrder(userId: string, orderNumber: string): Promise<OrderDetail> {
  return loadDetail(orderNumber, userId);
}

export async function syncPayment(userId: string, orderNumber: string): Promise<OrderDetail> {
  const order = await repository.findOrderByNumber(orderNumber);
  if (!order || order.buyerId !== userId) throw notFound();
  if (order.status === "pending_payment") {
    enforceRateLimit("order-sync", userId, 30, HOUR);
    try {
      await refreshPaymentStatus(orderNumber);
    } catch (error) {
      logger.warn("order_sync_failed", {
        order_number: orderNumber,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return loadDetail(orderNumber, userId);
}

async function participantOrder(userId: string, orderNumber: string): Promise<repository.OrderRow> {
  const order = await repository.findOrderByNumber(orderNumber);
  if (!order || (order.buyerId !== userId && order.sellerId !== userId)) throw notFound();
  return order;
}

export async function cancelOrder(
  user: SessionUser,
  orderNumber: string,
  body: CancelOrderBody,
): Promise<OrderDetail> {
  const order = await participantOrder(user.id, orderNumber);
  const effects: Effect[] = [];
  if (order.buyerId === user.id) {
    if (order.status !== "pending_payment") throw new AppError("INVALID_STATE_TRANSITION", 409);
    try {
      const outcome = await refreshPaymentStatus(orderNumber);
      if (outcome === "paid") throw new AppError("INVALID_STATE_TRANSITION", 409);
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.warn("cancel_status_check_failed", {
        order_number: orderNumber,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    await paymentGateway()
      .cancel(orderNumber)
      .catch((error: unknown) =>
        logger.warn("midtrans_cancel_error", {
          order_number: orderNumber,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    await effectTransaction(effects, async (tx) => {
      const locked = await repository.lockOrderById(tx, order.id);
      if (locked?.status !== "pending_payment") throw new AppError("INVALID_STATE_TRANSITION", 409);
      const result = await cancelUnpaid(tx, locked, "buyer_cancelled", { type: "buyer", id: user.id });
      effects.push(...result.effects);
    });
  } else {
    if (order.status !== "paid") throw new AppError("INVALID_STATE_TRANSITION", 409);
    if (!body.reason) throw fieldError("reason", "Pilih alasan pembatalan.");
    const reason = body.reason;
    await effectTransaction(effects, async (tx) => {
      const locked = await repository.lockOrderById(tx, order.id);
      if (locked?.status !== "paid") throw new AppError("INVALID_STATE_TRANSITION", 409);
      const result = await cancelPaid(tx, locked, reason, body.note?.trim() || null, {
        type: "seller",
        id: user.id,
      });
      effects.push(...result.effects);
    });
  }
  await runEffects(effects);
  return loadDetail(orderNumber, user.id);
}

export async function shipOrder(
  user: SessionUser,
  orderNumber: string,
  body: ShipOrderBody,
): Promise<OrderDetail> {
  const order = await participantOrder(user.id, orderNumber);
  if (order.sellerId !== user.id) throw new AppError("FORBIDDEN", 403);
  const courierName = body.courier_code === "other" ? (body.courier_name?.trim() ?? null) : null;
  const trackingNumber = body.tracking_number.toUpperCase();
  const effects: Effect[] = [];
  await effectTransaction(effects, async (tx) => {
    const locked = await repository.lockOrderById(tx, order.id);
    if (!locked) throw notFound();
    const result = await markShipped(
      tx,
      locked,
      {
        courierCode: body.courier_code,
        courierName,
        trackingNumber,
        courierLabel: courierLabel(body.courier_code, courierName) ?? body.courier_code,
      },
      { type: "seller", id: user.id },
    );
    effects.push(...result.effects);
  });
  await runEffects(effects);
  return loadDetail(orderNumber, user.id);
}

export async function editTracking(
  user: SessionUser,
  orderNumber: string,
  trackingNumber: string,
): Promise<OrderDetail> {
  const order = await participantOrder(user.id, orderNumber);
  if (order.sellerId !== user.id) throw new AppError("FORBIDDEN", 403);
  const at = now();
  await db.transaction(async (tx) => {
    const locked = await repository.lockOrderById(tx, order.id);
    if (locked?.status !== "shipped" || !locked.shippedAt)
      throw new AppError("INVALID_STATE_TRANSITION", 409);
    if (locked.trackingEditedAt || at.getTime() - locked.shippedAt.getTime() > TRACKING_EDIT_WINDOW_MS) {
      throw new AppError("TRACKING_EDIT_NOT_ALLOWED", 409);
    }
    await tx
      .update(orders)
      .set({ trackingNumber: trackingNumber.toUpperCase(), trackingEditedAt: at, updatedAt: at })
      .where(eq(orders.id, locked.id));
  });
  return loadDetail(orderNumber, user.id);
}

export async function confirmReceived(user: SessionUser, orderNumber: string): Promise<OrderDetail> {
  const order = await participantOrder(user.id, orderNumber);
  if (order.buyerId !== user.id) throw new AppError("FORBIDDEN", 403);
  const effects: Effect[] = [];
  await effectTransaction(effects, async (tx) => {
    const locked = await repository.lockOrderById(tx, order.id);
    if (locked?.status !== "shipped") throw new AppError("INVALID_STATE_TRANSITION", 409);
    const result = await completeOrder(tx, locked, { type: "buyer", id: user.id });
    effects.push(...result.effects);
  });
  await runEffects(effects);
  return loadDetail(orderNumber, user.id);
}

export async function getInvoice(userId: string, orderNumber: string): Promise<Invoice> {
  const row = await repository.findOrderView(orderNumber);
  if (!row || row.buyer_id !== userId) throw notFound();
  const env = getEnv();
  const snapshot = row.product_snapshot;
  const payable =
    row.status === "pending_payment" &&
    row.snap_token !== null &&
    Date.parse(row.payment_expires_at) > now().getTime();
  return {
    order_number: row.order_number,
    status: row.status,
    payment_state: invoicePaymentState(row.status),
    created_at: toWibIso(row.created_at),
    paid_at: toWibIsoOrNull(row.paid_at),
    payment_expires_at: toWibIso(row.payment_expires_at),
    cancelled_at: toWibIsoOrNull(row.cancelled_at),
    pay:
      payable && row.snap_token ? { snap_token: row.snap_token, redirect_url: row.snap_redirect_url } : null,
    platform: {
      name: env.APP_NAME,
      legal_name: env.COMPANY_LEGAL_NAME,
      address: env.COMPANY_ADDRESS,
    },
    buyer: { name: row.buyer_name, email: row.buyer_email },
    seller: { name: row.seller_name, username: row.seller_username },
    shipping_address: row.shipping_address_snapshot,
    product: {
      title: snapshot.title,
      condition: snapshot.condition,
      size: snapshot.size,
      brand: snapshot.brand,
    },
    item_price: Number(row.item_price),
    shipping_cost: Number(row.shipping_cost),
    total_amount: Number(row.total_amount),
    payment_type: row.payment_type,
  };
}

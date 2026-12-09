import { type OrderStatus, randomBase36 } from "@preloved/shared";
import { inArray } from "drizzle-orm";
import { db } from "../db/client";
import { cities, orderEvents, orders, provinces, reviews } from "../db/schema";
import { calculatePlatformFee, generateOrderNumber } from "../modules/orders/rules";
import { getSettings } from "../modules/settings/service";
import { type LedgerEntryInput, postLedgerEntries } from "../modules/wallet/ledger";

export type DemoSale = {
  productId: string;
  sellerId: string;
  sellerCityCode: string;
  title: string;
  slug: string;
  condition: string;
  size: string;
  brand: string;
  category: string;
  price: number;
  shippingCost: number;
  soldAt: Date;
  mediaId: string | null;
};

export type DemoBuyer = { id: string; cityCode: string; name: string };

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const reviewComments = [
  "Barang sesuai foto, pengiriman cepat.",
  "Kondisi bagus, penjual ramah.",
  "Sesuai deskripsi. Terima kasih!",
  null,
  "Packing rapi, recommended seller.",
] as const;

async function regionNames(codes: string[]): Promise<{
  cityNames: Map<string, string>;
  provinceNames: Map<string, string>;
}> {
  const cityRows = await db
    .select({ code: cities.code, name: cities.name })
    .from(cities)
    .where(inArray(cities.code, codes));
  const provinceRows = await db
    .select({ code: provinces.code, name: provinces.name })
    .from(provinces)
    .where(inArray(provinces.code, [...new Set(codes.map((code) => code.slice(0, 2)))]));
  return {
    cityNames: new Map(cityRows.map((row) => [row.code, row.name])),
    provinceNames: new Map(provinceRows.map((row) => [row.code, row.name])),
  };
}

function escrowHold(order: {
  id: string;
  sellerId: string;
  totalAmount: number;
  orderNumber: string;
}): LedgerEntryInput {
  return {
    userId: order.sellerId,
    bucket: "pending",
    direction: "credit",
    amount: order.totalAmount,
    entryType: "escrow_hold",
    referenceType: "order",
    referenceId: order.id,
    description: `Dana ditahan untuk pesanan ${order.orderNumber}`,
  };
}

function escrowRelease(order: {
  id: string;
  sellerId: string;
  totalAmount: number;
  orderNumber: string;
  fee: number;
}): LedgerEntryInput[] {
  const base = { userId: order.sellerId, referenceType: "order" as const, referenceId: order.id };
  return [
    {
      ...base,
      bucket: "pending",
      direction: "debit",
      amount: order.totalAmount,
      entryType: "escrow_release",
      description: `Dana pesanan ${order.orderNumber} dirilis`,
    },
    {
      ...base,
      bucket: "available",
      direction: "credit",
      amount: order.totalAmount,
      entryType: "escrow_release",
      description: `Dana pesanan ${order.orderNumber} dirilis`,
    },
    {
      ...base,
      bucket: "available",
      direction: "debit",
      amount: order.fee,
      entryType: "platform_fee",
      description: `Biaya platform pesanan ${order.orderNumber}`,
    },
  ];
}

export async function seedDemoOrders(sales: DemoSale[], buyers: DemoBuyer[]): Promise<number> {
  if (sales.length === 0 || buyers.length === 0) return 0;
  const settings = await getSettings();
  const feeSettings = {
    percent: settings.platform_fee_percent,
    flatIdr: settings.platform_fee_flat_idr,
    maxIdr: settings.platform_fee_max_idr,
  };
  const codes = [
    ...new Set([...sales.map((sale) => sale.sellerCityCode), ...buyers.map((buyer) => buyer.cityCode)]),
  ];
  const { cityNames, provinceNames } = await regionNames(codes);
  let created = 0;
  const postings: Array<{ at: Date; entries: LedgerEntryInput[] }> = [];
  for (const [index, sale] of sales.entries()) {
    const buyer = buyers[index % buyers.length];
    if (!buyer || buyer.id === sale.sellerId) continue;
    const inEscrow = index === sales.length - 1;
    const status: OrderStatus = inEscrow ? "shipped" : "completed";
    const paidAt = sale.soldAt;
    const createdAt = new Date(paidAt.getTime() - HOUR_MS);
    const shippedAt = new Date(paidAt.getTime() + DAY_MS);
    const completedAt = inEscrow ? null : new Date(shippedAt.getTime() + 3 * DAY_MS);
    const totalAmount = sale.price + sale.shippingCost;
    const fee = Math.min(calculatePlatformFee(sale.price, feeSettings), totalAmount);
    const orderId = Bun.randomUUIDv7();
    const orderNumber = generateOrderNumber(paidAt);
    const buyerProvince = buyer.cityCode.slice(0, 2);
    const sellerProvince = sale.sellerCityCode.slice(0, 2);
    await db.transaction(async (tx) => {
      await tx.insert(orders).values({
        id: orderId,
        orderNumber,
        buyerId: buyer.id,
        sellerId: sale.sellerId,
        productId: sale.productId,
        productSnapshot: {
          title: sale.title,
          slug: sale.slug,
          media_id: sale.mediaId,
          condition: sale.condition,
          size: sale.size,
          brand: sale.brand,
          category: sale.category,
        },
        shippingAddressSnapshot: {
          label: "Rumah",
          recipient_name: `${buyer.name} Demo`,
          phone: "081300000000",
          province_code: buyerProvince,
          province_name: provinceNames.get(buyerProvince) ?? buyerProvince,
          city_code: buyer.cityCode,
          city_name: cityNames.get(buyer.cityCode) ?? buyer.cityCode,
          district: "Kecamatan Demo",
          postal_code: "12345",
          full_address: "Jl. Demo No. 1",
        },
        originCitySnapshot: {
          city_code: sale.sellerCityCode,
          city_name: cityNames.get(sale.sellerCityCode) ?? null,
          province_code: sellerProvince,
          province_name: provinceNames.get(sellerProvince) ?? null,
        },
        itemPrice: sale.price,
        shippingCost: sale.shippingCost,
        totalAmount,
        platformFeePercent: String(feeSettings.percent),
        platformFeeFlatIdr: feeSettings.flatIdr,
        platformFeeMaxIdr: feeSettings.maxIdr,
        platformFeeAmount: fee,
        sellerNetAmount: totalAmount - fee,
        status,
        courierCode: "jne",
        courierName: "JNE",
        trackingNumber: `DEMO${randomBase36(10).toUpperCase()}`,
        paymentExpiresAt: new Date(createdAt.getTime() + DAY_MS),
        paidAt,
        shippedAt,
        completedAt,
        autoCompleteAt: inEscrow ? new Date(shippedAt.getTime() + 7 * DAY_MS) : null,
        idempotencyKey: `demo-${orderId}`,
        createdAt,
        updatedAt: completedAt ?? shippedAt,
      });
      const steps: Array<{
        from: OrderStatus | null;
        to: OrderStatus;
        actor: "buyer" | "seller" | "system";
        at: Date;
      }> = [
        { from: null, to: "pending_payment", actor: "buyer", at: createdAt },
        { from: "pending_payment", to: "paid", actor: "system", at: paidAt },
        { from: "paid", to: "shipped", actor: "seller", at: shippedAt },
      ];
      if (completedAt) steps.push({ from: "shipped", to: "completed", actor: "buyer", at: completedAt });
      await tx.insert(orderEvents).values(
        steps.map((step) => ({
          id: Bun.randomUUIDv7(),
          orderId,
          fromStatus: step.from,
          toStatus: step.to,
          actorType: step.actor,
          actorId: step.actor === "buyer" ? buyer.id : step.actor === "seller" ? sale.sellerId : null,
          createdAt: step.at,
        })),
      );
      if (completedAt) {
        const comment = reviewComments[index % reviewComments.length] ?? null;
        await tx.insert(reviews).values({
          id: Bun.randomUUIDv7(),
          orderId,
          reviewerId: buyer.id,
          sellerId: sale.sellerId,
          rating: 4 + (index % 2),
          comment,
          createdAt: new Date(completedAt.getTime() + HOUR_MS),
        });
      }
    });
    const ledgerOrder = { id: orderId, sellerId: sale.sellerId, totalAmount, orderNumber, fee };
    postings.push({ at: paidAt, entries: [escrowHold(ledgerOrder)] });
    if (completedAt) postings.push({ at: completedAt, entries: escrowRelease(ledgerOrder) });
    created += 1;
  }
  postings.sort((left, right) => left.at.getTime() - right.at.getTime());
  for (const posting of postings) {
    await db.transaction(async (tx) => {
      await postLedgerEntries(tx, posting.entries, { at: posting.at });
    });
  }
  return created;
}

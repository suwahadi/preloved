import { formatCityName, toWibIso } from "@preloved/shared";
import { and, eq, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { products, userAddresses } from "../../db/schema";
import { fieldError, notFound, unprocessable } from "../../lib/errors";
import { jobs } from "../../lib/jobs/queue";
import { now } from "../../lib/time/clock";
import * as repository from "./repository";
import type { Address, AddressBody, AddressPatchBody } from "./schemas";

export const MAX_ADDRESSES = 20;

export function toAddress(row: repository.AddressWithLocation): Address {
  return {
    id: row.id,
    label: row.label,
    recipient_name: row.recipientName,
    phone: row.phone,
    province: { code: row.provinceCode, name: row.provinceName },
    city: {
      code: row.cityCode,
      name: row.cityName,
      display_name: formatCityName({ name: row.cityName, type: row.cityType }),
    },
    district: row.district,
    postal_code: row.postalCode,
    full_address: row.fullAddress,
    is_default_shipping: row.isDefaultShipping,
    is_default_origin: row.isDefaultOrigin,
    created_at: toWibIso(row.createdAt),
  };
}

async function assertLocation(provinceCode: string, cityCode: string, executor: DbExecutor): Promise<void> {
  const city = await repository.findCity(cityCode, executor);
  if (!city || city.provinceCode !== provinceCode) {
    throw fieldError("city_code", "Kota/kabupaten tidak sesuai dengan provinsi.");
  }
}

export async function listAddresses(userId: string): Promise<Address[]> {
  return (await repository.listAddresses(userId)).map(toAddress);
}

export async function createAddress(userId: string, body: AddressBody): Promise<Address> {
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select id from users where id = ${userId} for update`);
    const existing = await repository.countAddresses(userId, tx);
    if (existing >= MAX_ADDRESSES) {
      throw unprocessable("VALIDATION_ERROR", `Maksimal ${MAX_ADDRESSES} alamat.`);
    }
    await assertLocation(body.province_code, body.city_code, tx);
    const isDefaultShipping = existing === 0 || body.is_default_shipping === true;
    const isDefaultOrigin = existing === 0 || body.is_default_origin === true;
    if (isDefaultShipping) await repository.clearDefaultFlag(tx, userId, "isDefaultShipping");
    if (isDefaultOrigin) await repository.clearDefaultFlag(tx, userId, "isDefaultOrigin");
    const [row] = await tx
      .insert(userAddresses)
      .values({
        userId,
        label: body.label,
        recipientName: body.recipient_name,
        phone: body.phone,
        provinceCode: body.province_code,
        cityCode: body.city_code,
        district: body.district,
        postalCode: body.postal_code,
        fullAddress: body.full_address,
        isDefaultShipping,
        isDefaultOrigin,
      })
      .returning({ id: userAddresses.id });
    if (!row) throw new Error("address insert failed");
    return { id: row.id, originChanged: isDefaultOrigin };
  });
  if (result.originChanged) await scheduleLocationUpdate(userId);
  const created = await repository.findAddress(userId, result.id);
  if (!created) throw notFound();
  return toAddress(created);
}

export async function updateAddress(
  userId: string,
  addressId: string,
  body: AddressPatchBody,
): Promise<Address> {
  const originChanged = await db.transaction(async (tx) => {
    await tx.execute(sql`select id from users where id = ${userId} for update`);
    const current = await repository.findAddress(userId, addressId, tx);
    if (!current) throw notFound("Alamat tidak ditemukan.");
    const provinceCode = body.province_code ?? current.provinceCode;
    const cityCode = body.city_code ?? current.cityCode;
    if (body.province_code !== undefined || body.city_code !== undefined) {
      await assertLocation(provinceCode, cityCode, tx);
    }
    if (body.is_default_shipping === false && current.isDefaultShipping) {
      throw fieldError("is_default_shipping", "Pilih alamat lain sebagai alamat utama terlebih dahulu.");
    }
    if (body.is_default_origin === false && current.isDefaultOrigin) {
      throw fieldError("is_default_origin", "Pilih alamat lain sebagai alamat asal terlebih dahulu.");
    }
    if (body.is_default_shipping && !current.isDefaultShipping) {
      await repository.clearDefaultFlag(tx, userId, "isDefaultShipping");
    }
    const becomesOrigin = body.is_default_origin === true && !current.isDefaultOrigin;
    if (becomesOrigin) await repository.clearDefaultFlag(tx, userId, "isDefaultOrigin");
    const locationChanged = provinceCode !== current.provinceCode || cityCode !== current.cityCode;
    await tx
      .update(userAddresses)
      .set({
        ...(body.label !== undefined ? { label: body.label } : {}),
        ...(body.recipient_name !== undefined ? { recipientName: body.recipient_name } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        provinceCode,
        cityCode,
        ...(body.district !== undefined ? { district: body.district } : {}),
        ...(body.postal_code !== undefined ? { postalCode: body.postal_code } : {}),
        ...(body.full_address !== undefined ? { fullAddress: body.full_address } : {}),
        ...(body.is_default_shipping ? { isDefaultShipping: true } : {}),
        ...(becomesOrigin ? { isDefaultOrigin: true } : {}),
        updatedAt: now(),
      })
      .where(and(eq(userAddresses.id, addressId), eq(userAddresses.userId, userId)));
    return becomesOrigin || (current.isDefaultOrigin && locationChanged);
  });
  if (originChanged) await scheduleLocationUpdate(userId);
  const updated = await repository.findAddress(userId, addressId);
  if (!updated) throw notFound();
  return toAddress(updated);
}

export async function deleteAddress(userId: string, addressId: string): Promise<void> {
  const deleted = await db
    .delete(userAddresses)
    .where(and(eq(userAddresses.id, addressId), eq(userAddresses.userId, userId)))
    .returning({ id: userAddresses.id });
  if (deleted.length === 0) throw notFound("Alamat tidak ditemukan.");
}

async function scheduleLocationUpdate(userId: string): Promise<void> {
  await jobs().send("product.update-location", { user_id: userId }, { singletonKey: `location:${userId}` });
}

export async function updateSellerListingLocations(userId: string): Promise<number> {
  const origin = await repository.findDefaultOrigin(userId);
  if (!origin) return 0;
  const updated = await db
    .update(products)
    .set({ provinceCode: origin.provinceCode, cityCode: origin.cityCode })
    .where(
      and(
        eq(products.sellerId, userId),
        eq(products.status, "active"),
        sql`(${products.cityCode} is distinct from ${origin.cityCode} or ${products.provinceCode} is distinct from ${origin.provinceCode})`,
      ),
    )
    .returning({ id: products.id });
  return updated.length;
}

export async function handleUpdateLocationJob(data: Record<string, unknown>): Promise<void> {
  if (typeof data.user_id !== "string") return;
  await updateSellerListingLocations(data.user_id);
}

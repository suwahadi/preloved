import { and, asc, count, desc, eq } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { cities, provinces, userAddresses } from "../../db/schema";

export type AddressRow = typeof userAddresses.$inferSelect;

export type AddressWithLocation = AddressRow & {
  provinceName: string;
  cityName: string;
  cityType: "kabupaten" | "kota";
};

const selection = {
  address: userAddresses,
  provinceName: provinces.name,
  cityName: cities.name,
  cityType: cities.type,
};

function flatten(row: {
  address: AddressRow;
  provinceName: string;
  cityName: string;
  cityType: "kabupaten" | "kota";
}): AddressWithLocation {
  return { ...row.address, provinceName: row.provinceName, cityName: row.cityName, cityType: row.cityType };
}

export async function listAddresses(userId: string): Promise<AddressWithLocation[]> {
  const rows = await db
    .select(selection)
    .from(userAddresses)
    .innerJoin(provinces, eq(provinces.code, userAddresses.provinceCode))
    .innerJoin(cities, eq(cities.code, userAddresses.cityCode))
    .where(eq(userAddresses.userId, userId))
    .orderBy(
      desc(userAddresses.isDefaultShipping),
      desc(userAddresses.isDefaultOrigin),
      asc(userAddresses.createdAt),
    );
  return rows.map(flatten);
}

export async function findAddress(
  userId: string,
  addressId: string,
  executor: DbExecutor = db,
): Promise<AddressWithLocation | undefined> {
  const [row] = await executor
    .select(selection)
    .from(userAddresses)
    .innerJoin(provinces, eq(provinces.code, userAddresses.provinceCode))
    .innerJoin(cities, eq(cities.code, userAddresses.cityCode))
    .where(and(eq(userAddresses.userId, userId), eq(userAddresses.id, addressId)))
    .limit(1);
  return row ? flatten(row) : undefined;
}

export async function countAddresses(userId: string, executor: DbExecutor = db): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(userAddresses)
    .where(eq(userAddresses.userId, userId));
  return row?.value ?? 0;
}

export async function findCity(code: string, executor: DbExecutor = db) {
  const [row] = await executor.select().from(cities).where(eq(cities.code, code)).limit(1);
  return row;
}

export async function findDefaultOrigin(userId: string, executor: DbExecutor = db) {
  const [row] = await executor
    .select()
    .from(userAddresses)
    .where(and(eq(userAddresses.userId, userId), eq(userAddresses.isDefaultOrigin, true)))
    .limit(1);
  return row;
}

export async function clearDefaultFlag(
  executor: DbExecutor,
  userId: string,
  flag: "isDefaultShipping" | "isDefaultOrigin",
): Promise<void> {
  await executor
    .update(userAddresses)
    .set({ [flag]: false })
    .where(and(eq(userAddresses.userId, userId), eq(userAddresses[flag], true)));
}

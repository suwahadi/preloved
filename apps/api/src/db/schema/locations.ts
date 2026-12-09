import { sql } from "drizzle-orm";
import { boolean, index, pgTable, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { createdAt, id, updatedAt } from "./columns";
import { cityTypeEnum } from "./enums";

export const provinces = pgTable("provinces", {
  code: varchar("code", { length: 2 }).primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
});

export const cities = pgTable(
  "cities",
  {
    code: varchar("code", { length: 5 }).primaryKey(),
    provinceCode: varchar("province_code", { length: 2 })
      .notNull()
      .references(() => provinces.code, { onDelete: "restrict" }),
    name: varchar("name", { length: 100 }).notNull(),
    type: cityTypeEnum("type").notNull(),
  },
  (table) => [index("cities_province_idx").on(table.provinceCode)],
);

export const userAddresses = pgTable(
  "user_addresses",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 40 }).notNull(),
    recipientName: varchar("recipient_name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    provinceCode: varchar("province_code", { length: 2 })
      .notNull()
      .references(() => provinces.code),
    cityCode: varchar("city_code", { length: 5 })
      .notNull()
      .references(() => cities.code),
    district: varchar("district", { length: 100 }).notNull(),
    postalCode: varchar("postal_code", { length: 5 }).notNull(),
    fullAddress: varchar("full_address", { length: 500 }).notNull(),
    isDefaultShipping: boolean("is_default_shipping").notNull().default(false),
    isDefaultOrigin: boolean("is_default_origin").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("user_addresses_user_idx").on(table.userId),
    uniqueIndex("user_addresses_default_shipping_unique")
      .on(table.userId)
      .where(sql`${table.isDefaultShipping}`),
    uniqueIndex("user_addresses_default_origin_unique").on(table.userId).where(sql`${table.isDefaultOrigin}`),
  ],
);

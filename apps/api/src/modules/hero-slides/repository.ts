import { HERO_SLIDE_LIMITS } from "@preloved/shared";
import { and, asc, count, eq, isNotNull, sql } from "drizzle-orm";
import { db, type Transaction } from "../../db/client";
import { heroSlides } from "../../db/schema";
import { now } from "../../lib/time/clock";

export type HeroSlideRow = typeof heroSlides.$inferSelect;
export type HeroSlideInsert = typeof heroSlides.$inferInsert;

const ordering = [asc(heroSlides.sortOrder), asc(heroSlides.createdAt)] as const;

export async function listAll(): Promise<HeroSlideRow[]> {
  return db
    .select()
    .from(heroSlides)
    .orderBy(...ordering);
}

export async function listPublic(): Promise<HeroSlideRow[]> {
  return db
    .select()
    .from(heroSlides)
    .where(and(eq(heroSlides.isActive, true), isNotNull(heroSlides.imageMediaId)))
    .orderBy(...ordering)
    .limit(HERO_SLIDE_LIMITS.maxActive);
}

export async function find(id: string): Promise<HeroSlideRow | undefined> {
  const [row] = await db.select().from(heroSlides).where(eq(heroSlides.id, id)).limit(1);
  return row;
}

export async function lock(tx: Transaction, id: string): Promise<HeroSlideRow | undefined> {
  const [row] = await tx.select().from(heroSlides).where(eq(heroSlides.id, id)).for("update");
  return row;
}

export async function lockActiveSet(tx: Transaction): Promise<number> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('hero_slides_active'))`);
  const [row] = await tx.select({ total: count() }).from(heroSlides).where(eq(heroSlides.isActive, true));
  return row?.total ?? 0;
}

export async function insert(tx: Transaction, values: HeroSlideInsert): Promise<HeroSlideRow> {
  const [row] = await tx.insert(heroSlides).values(values).returning();
  if (!row) throw new Error("hero slide insert failed");
  return row;
}

export async function update(
  tx: Transaction,
  id: string,
  values: Partial<HeroSlideInsert>,
): Promise<HeroSlideRow | undefined> {
  const [row] = await tx
    .update(heroSlides)
    .set({ ...values, updatedAt: now() })
    .where(eq(heroSlides.id, id))
    .returning();
  return row;
}

export async function remove(tx: Transaction, id: string): Promise<void> {
  await tx.delete(heroSlides).where(eq(heroSlides.id, id));
}

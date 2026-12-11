import type { OrderStatus, UserRole, UserStatus } from "@preloved/shared";
import { and, eq, isNull, type SQL, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { users } from "../../db/schema";
import { now } from "../../lib/time/clock";

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  suspended_reason: string | null;
  email_verified_at: string | null;
  created_at: string;
  last_login_at: string | null;
};

const userColumns = sql`u.id, u.name, u.email, u.username, u.phone, u.role, u.status, u.suspended_reason,
  u.email_verified_at, u.created_at, u.last_login_at`;

export async function listUsers(filters: {
  q?: string | undefined;
  status?: UserStatus | undefined;
  role?: UserRole | undefined;
  limit: number;
  offset: number;
}): Promise<{ rows: AdminUserRow[]; total: number }> {
  const conditions: SQL[] = [sql`true`];
  if (filters.status) conditions.push(sql`u.status = ${filters.status}`);
  if (filters.role) conditions.push(sql`u.role = ${filters.role}`);
  if (filters.q) {
    const pattern = `%${filters.q}%`;
    conditions.push(
      sql`(u.email ilike ${pattern} or u.name ilike ${pattern} or u.username ilike ${pattern} or u.id::text = ${filters.q})`,
    );
  }
  const where = sql.join(conditions, sql` and `);
  const [rows, totals] = await Promise.all([
    db.execute(sql`
      select ${userColumns} from users u where ${where}
      order by u.created_at desc, u.id desc
      limit ${filters.limit} offset ${filters.offset}
    `) as unknown as Promise<AdminUserRow[]>,
    db.execute(sql`select count(*)::int as total from users u where ${where}`) as unknown as Promise<
      Array<{ total: number }>
    >,
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function findUser(id: string): Promise<AdminUserRow | undefined> {
  const rows = (await db.execute(
    sql`select ${userColumns} from users u where u.id = ${id}`,
  )) as unknown as AdminUserRow[];
  return rows[0];
}

export type UserStatsRow = {
  orders_bought: number;
  orders_sold: number;
  completed_sales: number;
  active_listings: number;
  disputes_as_buyer: number;
  disputes_as_seller: number;
  reports_against: number;
};

export async function userStats(id: string): Promise<UserStatsRow> {
  const rows = (await db.execute(sql`
    select
      (select count(*)::int from orders o where o.buyer_id = ${id}) as orders_bought,
      (select count(*)::int from orders o where o.seller_id = ${id}) as orders_sold,
      (select count(*)::int from orders o where o.seller_id = ${id} and o.status = 'completed') as completed_sales,
      (select count(*)::int from products p where p.seller_id = ${id} and p.status in ('active', 'reserved')) as active_listings,
      (select count(*)::int from disputes d join orders o on o.id = d.order_id where o.buyer_id = ${id}) as disputes_as_buyer,
      (select count(*)::int from disputes d join orders o on o.id = d.order_id where o.seller_id = ${id}) as disputes_as_seller,
      (select count(*)::int from reports r where r.target_type = 'user' and r.target_id = ${id}) as reports_against
  `)) as unknown as UserStatsRow[];
  const row = rows[0];
  if (!row) throw new Error("userStats returned no row");
  return row;
}

export type UserBankAccountRow = {
  id: string;
  bank_name: string;
  account_holder_name: string;
  account_number_last4: string;
  account_number_hmac: string;
  is_default: boolean;
  is_verified: boolean;
  deleted_at: string | null;
  created_at: string;
};

export async function userBankAccounts(id: string): Promise<UserBankAccountRow[]> {
  return (await db.execute(sql`
    select id, bank_name, account_holder_name, account_number_last4, account_number_hmac,
      is_default, is_verified, deleted_at, created_at
    from bank_accounts where user_id = ${id}
    order by deleted_at nulls first, created_at desc
  `)) as unknown as UserBankAccountRow[];
}

export type UserOrderRow = {
  order_number: string;
  buyer_id: string;
  status: OrderStatus;
  total_amount: string;
  created_at: string;
};

export async function recentOrders(id: string, limit: number): Promise<UserOrderRow[]> {
  return (await db.execute(sql`
    select order_number, buyer_id, status, total_amount, created_at from orders
    where buyer_id = ${id} or seller_id = ${id}
    order by created_at desc, id desc limit ${limit}
  `)) as unknown as UserOrderRow[];
}

export async function lockUser(id: string, executor: DbExecutor) {
  const [row] = await executor
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      role: users.role,
      status: users.status,
      suspendedReason: users.suspendedReason,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.id, id))
    .for("update");
  return row;
}

export async function setStatus(
  id: string,
  status: UserStatus,
  suspendedReason: string | null,
  executor: DbExecutor,
): Promise<void> {
  await executor.update(users).set({ status, suspendedReason, updatedAt: now() }).where(eq(users.id, id));
}

export async function setPasswordHash(id: string, passwordHash: string, executor: DbExecutor): Promise<void> {
  await executor.update(users).set({ passwordHash, updatedAt: now() }).where(eq(users.id, id));
}

export async function markEmailVerified(id: string, executor: DbExecutor): Promise<void> {
  await executor
    .update(users)
    .set({ emailVerifiedAt: now(), updatedAt: now() })
    .where(and(eq(users.id, id), isNull(users.emailVerifiedAt)));
}

import type { ReviewStatus } from "@preloved/shared";
import { eq, sql } from "drizzle-orm";
import { db, type Transaction } from "../../db/client";
import { reviews } from "../../db/schema";

export type ReviewRow = typeof reviews.$inferSelect;

export async function lockReview(tx: Transaction, id: string): Promise<ReviewRow | undefined> {
  const [row] = await tx.select().from(reviews).where(eq(reviews.id, id)).limit(1).for("update");
  return row;
}

export type AdminReviewRow = {
  id: string;
  order_number: string;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  hidden_reason: string | null;
  created_at: string;
  product_title: string;
  reviewer_id: string;
  reviewer_name: string;
  seller_id: string;
  seller_name: string;
  seller_username: string | null;
  report_count: number;
};

const adminSelect = sql`
  select r.id, o.order_number, r.rating, r.comment, r.status, r.hidden_reason, r.created_at,
    o.product_snapshot->>'title' as product_title,
    r.reviewer_id, ru.name as reviewer_name, r.seller_id, su.name as seller_name, su.username as seller_username,
    (select count(*)::int from reports rp where rp.target_type = 'review' and rp.target_id = r.id) as report_count
  from reviews r
  join orders o on o.id = r.order_id
  join users ru on ru.id = r.reviewer_id
  join users su on su.id = r.seller_id
`;

export async function listAdminReviews(options: {
  status?: ReviewStatus;
  reported: boolean;
  page: number;
  limit: number;
}): Promise<{ rows: AdminReviewRow[]; total: number }> {
  const conditions = [sql`true`];
  if (options.status) conditions.push(sql`r.status = ${options.status}`);
  if (options.reported) {
    conditions.push(
      sql`exists (select 1 from reports rp where rp.target_type = 'review' and rp.target_id = r.id)`,
    );
  }
  const where = sql.join(conditions, sql` and `);
  const rows = (await db.execute(sql`
    ${adminSelect} where ${where}
    order by r.created_at desc, r.id desc
    limit ${options.limit} offset ${(options.page - 1) * options.limit}
  `)) as unknown as AdminReviewRow[];
  const totals = (await db.execute(sql`
    select count(*)::int as total from reviews r where ${where}
  `)) as unknown as Array<{ total: number }>;
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function findAdminReview(id: string): Promise<AdminReviewRow | undefined> {
  const rows = (await db.execute(sql`${adminSelect} where r.id = ${id}`)) as unknown as AdminReviewRow[];
  return rows[0];
}

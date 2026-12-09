import type { ReportStatus, ReportTargetType } from "@preloved/shared";
import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { reports, users } from "../../db/schema";

export type ReportRow = typeof reports.$inferSelect;
export type ReportWithReporter = ReportRow & { reporterName: string; reporterEmail: string };

export async function findOpenReport(
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string,
): Promise<ReportRow | undefined> {
  const [row] = await db
    .select()
    .from(reports)
    .where(
      and(
        eq(reports.reporterId, reporterId),
        eq(reports.targetType, targetType),
        eq(reports.targetId, targetId),
        eq(reports.status, "open"),
      ),
    )
    .limit(1);
  return row;
}

export async function insertReport(values: typeof reports.$inferInsert): Promise<ReportRow> {
  const [row] = await db.insert(reports).values(values).returning();
  if (!row) throw new Error("report insert failed");
  return row;
}

export async function findProductTarget(productId: string) {
  const rows = (await db.execute(sql`
    select id, title, slug, status, seller_id from products where id = ${productId}
  `)) as unknown as Array<{ id: string; title: string; slug: string; status: string; seller_id: string }>;
  return rows[0];
}

export async function findUserTarget(userId: string) {
  const rows = (await db.execute(sql`
    select id, name, username, status from users where id = ${userId} and status <> 'deleted'
  `)) as unknown as Array<{ id: string; name: string; username: string | null; status: string }>;
  return rows[0];
}

export async function findMessageTarget(messageId: string) {
  const rows = (await db.execute(sql`
    select m.id, m.conversation_id, m.sender_id, m.type, m.body, m.created_at,
      c.buyer_id, c.seller_id, c.product_id
    from messages m join conversations c on c.id = m.conversation_id
    where m.id = ${messageId}
  `)) as unknown as Array<{
    id: string;
    conversation_id: string;
    sender_id: string | null;
    type: string;
    body: string | null;
    created_at: string;
    buyer_id: string;
    seller_id: string;
    product_id: string;
  }>;
  return rows[0];
}

export type ContextMessage = {
  id: string;
  sender_id: string | null;
  type: string;
  body: string | null;
  offer_id: string | null;
  created_at: string;
  media_ids: string[] | null;
};

export async function messagesAround(
  conversationId: string,
  messageId: string,
  span: number,
): Promise<ContextMessage[]> {
  return (await db.execute(sql`
    with target as (select created_at, id from messages where id = ${messageId}),
    picked as (
      (select m.* from messages m, target t
        where m.conversation_id = ${conversationId} and (m.created_at, m.id) < (t.created_at, t.id)
        order by m.created_at desc, m.id desc limit ${span})
      union all
      (select m.* from messages m where m.id = ${messageId})
      union all
      (select m.* from messages m, target t
        where m.conversation_id = ${conversationId} and (m.created_at, m.id) > (t.created_at, t.id)
        order by m.created_at, m.id limit ${span})
    )
    select p.id, p.sender_id, p.type, p.body, p.offer_id,
      to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
      (select array_agg(ma.media_id order by ma.position) from message_attachments ma where ma.message_id = p.id)
        as media_ids
    from picked p
    order by p.created_at, p.id
  `)) as unknown as ContextMessage[];
}

export async function findReviewTarget(reviewId: string) {
  const rows = (await db.execute(sql`
    select id, rating, comment, seller_id, reviewer_id, status from reviews where id = ${reviewId}
  `)) as unknown as Array<{
    id: string;
    rating: number;
    comment: string | null;
    seller_id: string;
    reviewer_id: string;
    status: string;
  }>;
  return rows[0];
}

function filters(query: { status?: ReportStatus | undefined; target_type?: ReportTargetType | undefined }) {
  return and(
    query.status ? eq(reports.status, query.status) : undefined,
    query.target_type ? eq(reports.targetType, query.target_type) : undefined,
  );
}

const withReporter = {
  report: reports,
  reporterName: users.name,
  reporterEmail: users.email,
};

export async function listReports(
  query: { status?: ReportStatus | undefined; target_type?: ReportTargetType | undefined },
  page: number,
  limit: number,
): Promise<{ rows: ReportWithReporter[]; total: number }> {
  const rows = await db
    .select(withReporter)
    .from(reports)
    .innerJoin(users, eq(users.id, reports.reporterId))
    .where(filters(query))
    .orderBy(desc(reports.createdAt), desc(reports.id))
    .limit(limit)
    .offset((page - 1) * limit);
  const [total] = await db.select({ value: count() }).from(reports).where(filters(query));
  return {
    rows: rows.map((row) => ({
      ...row.report,
      reporterName: row.reporterName,
      reporterEmail: row.reporterEmail,
    })),
    total: total?.value ?? 0,
  };
}

export async function findReport(
  id: string,
  executor: DbExecutor = db,
): Promise<ReportWithReporter | undefined> {
  const [row] = await executor
    .select(withReporter)
    .from(reports)
    .innerJoin(users, eq(users.id, reports.reporterId))
    .where(eq(reports.id, id))
    .limit(1);
  return row
    ? { ...row.report, reporterName: row.reporterName, reporterEmail: row.reporterEmail }
    : undefined;
}

export async function lockReport(executor: DbExecutor, id: string): Promise<ReportRow | undefined> {
  const [row] = await executor.select().from(reports).where(eq(reports.id, id)).for("update").limit(1);
  return row;
}

export async function updateReport(
  executor: DbExecutor,
  id: string,
  values: Partial<typeof reports.$inferInsert>,
): Promise<void> {
  await executor.update(reports).set(values).where(eq(reports.id, id));
}

export async function countOpenSince(since: Date): Promise<{ recent: number; open: number }> {
  const [recent] = await db
    .select({ value: count() })
    .from(reports)
    .where(and(eq(reports.status, "open"), gt(reports.createdAt, since)));
  const [open] = await db.select({ value: count() }).from(reports).where(eq(reports.status, "open"));
  return { recent: recent?.value ?? 0, open: open?.value ?? 0 };
}

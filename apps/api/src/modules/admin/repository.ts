import type { LegalDocumentType } from "@preloved/shared";
import { and, count, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import { db } from "../../db/client";
import { adminAuditLogs, legalDocuments, users } from "../../db/schema";

export type AuditLogFilter = {
  adminId?: string | undefined;
  action?: string | undefined;
  targetType?: string | undefined;
  targetId?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
};

function auditConditions(filter: AuditLogFilter): SQL | undefined {
  const conditions: SQL[] = [];
  if (filter.adminId) conditions.push(eq(adminAuditLogs.adminId, filter.adminId));
  if (filter.action) conditions.push(eq(adminAuditLogs.action, filter.action));
  if (filter.targetType) conditions.push(eq(adminAuditLogs.targetType, filter.targetType));
  if (filter.targetId) conditions.push(eq(adminAuditLogs.targetId, filter.targetId));
  if (filter.from) conditions.push(gte(adminAuditLogs.createdAt, filter.from));
  if (filter.to) conditions.push(lt(adminAuditLogs.createdAt, filter.to));
  return conditions.length > 0 ? and(...conditions) : undefined;
}

export async function listAuditLogs(filter: AuditLogFilter, page: number, limit: number) {
  const where = auditConditions(filter);
  const [rows, totals] = await Promise.all([
    db
      .select({ log: adminAuditLogs, adminName: users.name, adminEmail: users.email })
      .from(adminAuditLogs)
      .innerJoin(users, eq(users.id, adminAuditLogs.adminId))
      .where(where)
      .orderBy(desc(adminAuditLogs.createdAt), desc(adminAuditLogs.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(adminAuditLogs).where(where),
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function listLegalDocuments(type: LegalDocumentType | undefined) {
  return db
    .select()
    .from(legalDocuments)
    .where(type ? eq(legalDocuments.type, type) : undefined)
    .orderBy(legalDocuments.type, desc(legalDocuments.version))
    .limit(200);
}

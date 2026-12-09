import { type DbExecutor, db } from "../../db/client";
import { adminAuditLogs } from "../../db/schema";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";

export type AuditInput = {
  adminId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export async function writeAuditLog(input: AuditInput, executor: DbExecutor = db): Promise<void> {
  await executor.insert(adminAuditLogs).values({
    adminId: input.adminId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
    reason: input.reason ?? null,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent?.slice(0, 500) ?? null,
    createdAt: now(),
  });
}

type AuditRequestContext = {
  var: { user: SessionUser | null; clientIp: string };
  req: { header(name: string): string | undefined };
};

export function auditContext(c: AuditRequestContext): {
  adminId: string;
  ipAddress: string;
  userAgent: string | null;
} {
  const user = c.var.user;
  if (!user) throw new Error("auditContext requires an authenticated admin");
  return { adminId: user.id, ipAddress: c.var.clientIp, userAgent: c.req.header("user-agent") ?? null };
}

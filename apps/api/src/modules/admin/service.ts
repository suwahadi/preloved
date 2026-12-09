import { addDays, type LegalDocumentType, toWibIso } from "@preloved/shared";
import { getEnv } from "../../config/env";
import { db } from "../../db/client";
import { jobs } from "../../lib/jobs/queue";
import { snapshotMetrics } from "../../lib/metrics";
import { readinessChecks } from "../health/routes";
import { publishDocument } from "../legal/service";
import {
  invalidateSettingsCache,
  loadSettings,
  type PlatformSettings,
  updateSettings,
} from "../settings/service";
import { writeAuditLog } from "./audit";
import { listAuditLogs, listLegalDocuments } from "./repository";

export type AdminActor = { adminId: string; ipAddress: string; userAgent: string | null };

export async function getPlatformSettings(): Promise<PlatformSettings> {
  return loadSettings();
}

export async function patchPlatformSettings(
  actor: AdminActor,
  values: Partial<PlatformSettings>,
  reason: string | undefined,
): Promise<PlatformSettings> {
  try {
    return await db.transaction(async (tx) => {
      const { before, after } = await updateSettings(values, actor.adminId, tx);
      const changedKeys = Object.keys(values) as Array<keyof PlatformSettings>;
      await writeAuditLog(
        {
          ...actor,
          action: "settings.update",
          targetType: "platform_settings",
          before: Object.fromEntries(changedKeys.map((key) => [key, before[key]])),
          after: Object.fromEntries(changedKeys.map((key) => [key, after[key]])),
          reason: reason ?? null,
        },
        tx,
      );
      return after;
    });
  } catch (error) {
    invalidateSettingsCache();
    throw error;
  }
}

export async function publishLegalDocument(
  actor: AdminActor,
  input: { type: LegalDocumentType; content_md: string; reason?: string | undefined },
) {
  return db.transaction(async (tx) => {
    const document = await publishDocument(
      { type: input.type, contentMd: input.content_md, createdBy: actor.adminId },
      tx,
    );
    await writeAuditLog(
      {
        ...actor,
        action: "legal.publish",
        targetType: "legal_document",
        targetId: document.id,
        after: { type: document.type, version: document.version },
        reason: input.reason ?? null,
      },
      tx,
    );
    return document;
  });
}

export const getLegalDocuments = (type: LegalDocumentType | undefined) => listLegalDocuments(type);

function wibDateStart(date: string): Date {
  return new Date(`${date}T00:00:00+07:00`);
}

export async function getAuditLogs(query: {
  page: number;
  limit: number;
  admin_id?: string | undefined;
  action?: string | undefined;
  target_type?: string | undefined;
  target_id?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}) {
  const { rows, total } = await listAuditLogs(
    {
      adminId: query.admin_id,
      action: query.action,
      targetType: query.target_type,
      targetId: query.target_id,
      from: query.from ? wibDateStart(query.from) : undefined,
      to: query.to ? addDays(wibDateStart(query.to), 1) : undefined,
    },
    query.page,
    query.limit,
  );
  return {
    total,
    items: rows.map(({ log, adminName, adminEmail }) => ({
      id: log.id,
      admin: { id: log.adminId, name: adminName, email: adminEmail },
      action: log.action,
      target_type: log.targetType,
      target_id: log.targetId,
      before: log.before,
      after: log.after,
      reason: log.reason,
      ip_address: log.ipAddress,
      created_at: toWibIso(log.createdAt),
    })),
  };
}

export async function getSystemMetrics() {
  const [checks, failedJobs] = await Promise.all([
    readinessChecks(),
    jobs()
      .failedCount()
      .catch(() => null),
  ]);
  const env = getEnv();
  return {
    ...snapshotMetrics(),
    db_pool_max: env.DATABASE_POOL_MAX,
    failed_jobs: failedJobs,
    checks,
    release: env.GIT_SHA ?? null,
  };
}

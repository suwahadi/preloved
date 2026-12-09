import type { LegalDocumentType } from "@preloved/shared";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { legalDocuments, userConsents } from "../../db/schema";
import { notFound } from "../../lib/errors";
import { now } from "../../lib/time/clock";

export const CONSENT_DOCUMENT_TYPES: LegalDocumentType[] = ["terms", "privacy"];

export async function getActiveDocument(type: LegalDocumentType, executor: DbExecutor = db) {
  const [document] = await executor
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.type, type))
    .orderBy(desc(legalDocuments.version))
    .limit(1);
  return document ?? null;
}

export async function getActiveDocumentOrThrow(type: LegalDocumentType) {
  const document = await getActiveDocument(type);
  if (!document) throw notFound("Dokumen belum tersedia.");
  return document;
}

export async function getActiveConsentDocuments(executor: DbExecutor = db) {
  const rows = await executor.execute<{ id: string; type: LegalDocumentType; version: number }>(sql`
    select distinct on (type) id, type, version
    from legal_documents
    where type in ('terms', 'privacy')
    order by type, version desc
  `);
  return [...rows];
}

export async function recordConsents(
  userId: string,
  documentIds: string[],
  ipAddress: string | null,
  executor: DbExecutor = db,
): Promise<void> {
  if (documentIds.length === 0) return;
  await executor
    .insert(userConsents)
    .values(documentIds.map((documentId) => ({ userId, documentId, ipAddress, acceptedAt: now() })))
    .onConflictDoNothing();
}

export async function pendingConsentDocuments(userId: string, executor: DbExecutor = db) {
  const active = await getActiveConsentDocuments(executor);
  if (active.length === 0) return [];
  const accepted = await executor
    .select({ documentId: userConsents.documentId })
    .from(userConsents)
    .where(
      and(
        eq(userConsents.userId, userId),
        inArray(
          userConsents.documentId,
          active.map((document) => document.id),
        ),
      ),
    );
  const acceptedIds = new Set(accepted.map((row) => row.documentId));
  return active.filter((document) => !acceptedIds.has(document.id));
}

export async function publishDocument(
  input: { type: LegalDocumentType; contentMd: string; createdBy: string | null },
  executor: DbExecutor = db,
) {
  const current = await getActiveDocument(input.type, executor);
  const [document] = await executor
    .insert(legalDocuments)
    .values({
      type: input.type,
      version: (current?.version ?? 0) + 1,
      contentMd: input.contentMd,
      createdBy: input.createdBy,
      publishedAt: now(),
    })
    .returning();
  if (!document) throw new Error("Failed to publish legal document");
  return document;
}

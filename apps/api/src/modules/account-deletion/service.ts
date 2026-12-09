import { db } from "../../db/client";
import { queueEmail } from "../../lib/email/service";
import { AppError, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { enforceRateLimit, HOUR } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import { writeAuditLog } from "../admin/audit";
import { verifyPassword } from "../auth/password-policy";
import { deleteMediaAfterCommit, markMediaForDeletion } from "../media/service";
import { archiveSellerListings } from "../products/repository";
import * as repository from "./repository";
import type { DeleteAccountBody, DeletionCheck } from "./schemas";

const REAUTH_WINDOW_MS = 10 * 60_000;

export type DeletionContext = {
  userId: string;
  sessionId: string;
  ipAddress: string;
  userAgent: string | null;
};

function isBlocked(blockers: repository.DeletionBlockers): boolean {
  return blockers.active_orders > 0 || blockers.active_withdrawals > 0 || blockers.wallet_balance > 0;
}

export async function checkDeletion(userId: string): Promise<DeletionCheck> {
  const [blockers, user] = await Promise.all([
    repository.deletionBlockers(userId),
    repository.findCredentials(userId),
  ]);
  if (!user) throw notFound();
  return { allowed: !isBlocked(blockers), requires_password: user.passwordHash !== null, blockers };
}

async function assertReauthenticated(
  passwordHash: string | null,
  password: string | undefined,
  sessionId: string,
): Promise<void> {
  if (passwordHash) {
    if (!password || !(await verifyPassword(password, passwordHash))) {
      throw new AppError("PASSWORD_INCORRECT", 422, {
        details: [{ field: "password", message: "Password salah." }],
      });
    }
    return;
  }
  const createdAt = await repository.sessionCreatedAt(sessionId);
  if (!createdAt || now().getTime() - createdAt.getTime() > REAUTH_WINDOW_MS) {
    throw new AppError("REAUTH_REQUIRED", 403);
  }
}

export async function deleteAccount(context: DeletionContext, body: DeleteAccountBody): Promise<void> {
  enforceRateLimit("account-delete", context.userId, 5, HOUR);
  const current = await repository.findCredentials(context.userId);
  if (!current) throw notFound();
  await assertReauthenticated(current.passwordHash, body.password, context.sessionId);

  const at = now();
  const { originalEmail, mediaIds } = await db.transaction(async (tx) => {
    const user = await repository.lockUserAndWallet(tx, context.userId);
    if (!user || user.status === "deleted") throw notFound();
    const blockers = await repository.deletionBlockers(context.userId, tx);
    if (isBlocked(blockers)) {
      throw new AppError("ACCOUNT_DELETE_BLOCKED", 409, {
        details: [
          { field: "active_orders", message: String(blockers.active_orders) },
          { field: "active_withdrawals", message: String(blockers.active_withdrawals) },
          { field: "wallet_balance", message: String(blockers.wallet_balance) },
        ],
      });
    }
    const archived = await archiveSellerListings(
      context.userId,
      ["draft", "pending_review", "active", "rejected", "archived"],
      tx,
    );
    const listingMedia = await repository.removeListingImages(tx, archived);
    const media = user.avatarMediaId ? [...listingMedia, user.avatarMediaId] : listingMedia;
    await repository.expireBuyerOffers(tx, context.userId);
    await repository.scrubBankAccounts(tx, context.userId, at);
    await repository.removePersonalRecords(tx, context.userId);
    await repository.anonymizeUser(tx, context.userId, at);
    await markMediaForDeletion(tx, media);
    await writeAuditLog(
      {
        adminId: context.userId,
        action: "user.self_delete",
        targetType: "user",
        targetId: context.userId,
        after: { status: "deleted", archived_products: archived.length, deleted_media: media.length },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
    return { originalEmail: user.email, mediaIds: media };
  });

  logger.security("account_deleted", { user_id: context.userId });
  await queueEmail({ to: originalEmail, template: "account_deleted", data: {} });
  await deleteMediaAfterCommit(mediaIds);
}

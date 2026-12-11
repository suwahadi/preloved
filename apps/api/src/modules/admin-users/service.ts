import { toWibIso, toWibIsoOrNull } from "@preloved/shared";
import { db } from "../../db/client";
import { emailEffect, runEffects, securityNoticeEffect } from "../../lib/effects";
import { forbidden, invalidTransition, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { offsetMeta } from "../../lib/openapi";
import { writeAuditLog } from "../admin/audit";
import { assertPasswordAllowed, hashPassword } from "../auth/password-policy";
import { revokeAllSessions } from "../auth/session-store";
import { invalidateUserTokens } from "../auth/tokens";
import * as bankRepository from "../bank-accounts/repository";
import { archiveSellerListings } from "../products/repository";
import { findWallet } from "../wallet/repository";
import * as repository from "./repository";
import type { AdminUserDetail, AdminUserSummary, AdminUsersQuery } from "./schemas";

export type AdminActor = { adminId: string; ipAddress: string; userAgent: string | null };

const RECENT_ORDER_LIMIT = 10;

function presentSummary(row: repository.AdminUserRow): AdminUserSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    username: row.username,
    role: row.role,
    status: row.status,
    email_verified: row.email_verified_at !== null,
    created_at: toWibIso(row.created_at),
    last_login_at: toWibIsoOrNull(row.last_login_at),
  };
}

export async function listUsers(query: AdminUsersQuery) {
  const { rows, total } = await repository.listUsers({
    q: query.q,
    status: query.status,
    role: query.role,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { data: rows.map(presentSummary), meta: offsetMeta(query.page, query.limit, total) };
}

export async function getUser(id: string): Promise<AdminUserDetail> {
  const row = await repository.findUser(id);
  if (!row) throw notFound();
  const [wallet, stats, accounts, orders] = await Promise.all([
    findWallet(id),
    repository.userStats(id),
    repository.userBankAccounts(id),
    repository.recentOrders(id, RECENT_ORDER_LIMIT),
  ]);
  const bankAccounts = await Promise.all(
    accounts.map(async (account) => ({
      id: account.id,
      bank_name: account.bank_name,
      account_holder_name: account.account_holder_name,
      account_number_last4: account.account_number_last4,
      is_default: account.is_default,
      is_verified: account.is_verified,
      shared_account_owners: await bankRepository.sharedHmacOwners(account.account_number_hmac, id),
      deleted: account.deleted_at !== null,
      created_at: toWibIso(account.created_at),
    })),
  );
  return {
    ...presentSummary(row),
    phone: row.phone,
    suspended_reason: row.suspended_reason,
    wallet,
    stats,
    bank_accounts: bankAccounts,
    recent_orders: orders.map((order) => ({
      order_number: order.order_number,
      role: order.buyer_id === id ? "buying" : "selling",
      status: order.status,
      total_amount: Number(order.total_amount),
      created_at: toWibIso(order.created_at),
    })),
  };
}

export async function suspendUser(actor: AdminActor, id: string, reason: string): Promise<AdminUserDetail> {
  if (id === actor.adminId) throw forbidden("FORBIDDEN", "Tidak bisa membekukan akun sendiri.");
  await db.transaction(async (tx) => {
    const user = await repository.lockUser(id, tx);
    if (!user) throw notFound();
    if (user.role === "admin") throw forbidden("FORBIDDEN", "Admin tidak bisa dibekukan.");
    if (user.status !== "active") throw invalidTransition();
    await repository.setStatus(id, "suspended", reason, tx);
    const archived = await archiveSellerListings(id, ["active", "pending_review"], tx);
    const revoked = await revokeAllSessions(id, {}, tx);
    await writeAuditLog(
      {
        ...actor,
        action: "user.suspend",
        targetType: "user",
        targetId: id,
        before: { status: user.status },
        after: { status: "suspended", archived_products: archived.length, revoked_sessions: revoked },
        reason,
      },
      tx,
    );
  });
  await runEffects([emailEffect(id, "account_suspended", { reason })]);
  return getUser(id);
}

export async function setUserPassword(
  actor: AdminActor,
  id: string,
  password: string,
): Promise<AdminUserDetail> {
  if (id === actor.adminId) {
    throw forbidden("FORBIDDEN", "Ganti password akun sendiri lewat halaman Keamanan akun.");
  }
  const target = await repository.findUser(id);
  if (!target) throw notFound();
  if (target.status === "deleted") throw invalidTransition();
  assertPasswordAllowed(password, { email: target.email, username: target.username });
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const user = await repository.lockUser(id, tx);
    if (!user) throw notFound();
    if (user.status === "deleted") throw invalidTransition();
    await repository.setPasswordHash(id, passwordHash, tx);
    await invalidateUserTokens(id, "password_reset", tx);
    const revoked = await revokeAllSessions(id, {}, tx);
    await writeAuditLog(
      {
        ...actor,
        action: "user.password_set",
        targetType: "user",
        targetId: id,
        before: null,
        after: { revoked_sessions: revoked },
        reason: null,
      },
      tx,
    );
  });
  await runEffects([
    emailEffect(id, "password_changed_by_admin", {}),
    securityNoticeEffect(
      id,
      "Password diubah oleh admin",
      "Admin mengubah password akun kamu. Segera ganti password di halaman Keamanan akun.",
    ),
  ]);
  logger.security("password_set_by_admin", { user_id: id, admin_id: actor.adminId });
  return getUser(id);
}

export async function verifyUserEmail(actor: AdminActor, id: string): Promise<AdminUserDetail> {
  await db.transaction(async (tx) => {
    const user = await repository.lockUser(id, tx);
    if (!user) throw notFound();
    if (user.status === "deleted" || user.emailVerifiedAt !== null) throw invalidTransition();
    await repository.markEmailVerified(id, tx);
    await invalidateUserTokens(id, "email_verification", tx);
    await writeAuditLog(
      {
        ...actor,
        action: "user.email_verify",
        targetType: "user",
        targetId: id,
        before: { email_verified: false },
        after: { email_verified: true },
        reason: null,
      },
      tx,
    );
  });
  return getUser(id);
}

export async function unsuspendUser(
  actor: AdminActor,
  id: string,
  reason: string | null,
): Promise<AdminUserDetail> {
  await db.transaction(async (tx) => {
    const user = await repository.lockUser(id, tx);
    if (!user) throw notFound();
    if (user.status !== "suspended") throw invalidTransition();
    await repository.setStatus(id, "active", null, tx);
    await writeAuditLog(
      {
        ...actor,
        action: "user.unsuspend",
        targetType: "user",
        targetId: id,
        before: { status: user.status, suspended_reason: user.suspendedReason },
        after: { status: "active" },
        reason,
      },
      tx,
    );
  });
  return getUser(id);
}

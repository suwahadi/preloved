import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { mediaObjects } from "./catalog";
import { bytea, createdAt, id, money, timestamptz, updatedAt } from "./columns";
import {
  ledgerDirectionEnum,
  ledgerEntryTypeEnum,
  reconciliationStatusEnum,
  walletBucketEnum,
  withdrawalStatusEnum,
} from "./enums";

export const wallets = pgTable(
  "wallets",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "restrict" }),
    pendingBalance: money("pending_balance").notNull().default(0),
    availableBalance: money("available_balance").notNull().default(0),
    lockedBalance: money("locked_balance").notNull().default(0),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("wallets_pending_nonneg", sql`${table.pendingBalance} >= 0`),
    check("wallets_available_nonneg", sql`${table.availableBalance} >= 0`),
    check("wallets_locked_nonneg", sql`${table.lockedBalance} >= 0`),
  ],
);

export const walletLedgerEntries = pgTable(
  "wallet_ledger_entries",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    bucket: walletBucketEnum("bucket").notNull(),
    direction: ledgerDirectionEnum("direction").notNull(),
    amount: money("amount").notNull(),
    balanceAfter: money("balance_after").notNull(),
    entryType: ledgerEntryTypeEnum("entry_type").notNull(),
    referenceType: varchar("reference_type", { length: 30 }).notNull(),
    referenceId: uuid("reference_id").notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 200 }).notNull(),
    description: varchar("description", { length: 200 }).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("wallet_ledger_idempotency_unique").on(table.idempotencyKey),
    index("wallet_ledger_user_created_idx").on(table.userId, table.createdAt.desc(), table.id),
    index("wallet_ledger_reference_idx").on(table.referenceType, table.referenceId),
    check("wallet_ledger_amount_positive", sql`${table.amount} > 0`),
    check("wallet_ledger_balance_nonneg", sql`${table.balanceAfter} >= 0`),
  ],
);

export const bankAccounts = pgTable(
  "bank_accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    bankCode: varchar("bank_code", { length: 20 }).notNull(),
    bankName: varchar("bank_name", { length: 80 }).notNull(),
    accountNumberEncrypted: bytea("account_number_encrypted").notNull(),
    accountNumberIv: bytea("account_number_iv").notNull(),
    encryptionKeyVersion: smallint("encryption_key_version").notNull(),
    accountNumberLast4: char("account_number_last4", { length: 4 }).notNull(),
    accountNumberHmac: varchar("account_number_hmac", { length: 64 }).notNull(),
    accountHolderName: varchar("account_holder_name", { length: 120 }).notNull(),
    isVerified: boolean("is_verified").notNull().default(false),
    verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "set null" }),
    verifiedAt: timestamptz("verified_at"),
    isDefault: boolean("is_default").notNull().default(false),
    usableAfter: timestamptz("usable_after").notNull(),
    deletedAt: timestamptz("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("bank_accounts_user_idx").on(table.userId),
    index("bank_accounts_hmac_idx").on(table.accountNumberHmac),
    uniqueIndex("bank_accounts_default_unique")
      .on(table.userId)
      .where(sql`${table.isDefault} and ${table.deletedAt} is null`),
  ],
);

export type BankAccountSnapshot = {
  bank_code: string;
  bank_name: string;
  account_holder_name: string;
  account_number_last4: string;
  account_number_encrypted: string;
  account_number_iv: string;
  encryption_key_version: number;
};

export const withdrawals = pgTable(
  "withdrawals",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    bankAccountId: uuid("bank_account_id")
      .notNull()
      .references(() => bankAccounts.id, { onDelete: "restrict" }),
    bankAccountSnapshot: jsonb("bank_account_snapshot").$type<BankAccountSnapshot>().notNull(),
    amount: money("amount").notNull(),
    adminFee: money("admin_fee").notNull(),
    netAmount: money("net_amount").notNull(),
    status: withdrawalStatusEnum("status").notNull().default("requested"),
    proofMediaId: uuid("proof_media_id").references(() => mediaObjects.id, { onDelete: "restrict" }),
    rejectionReason: text("rejection_reason"),
    processedBy: uuid("processed_by").references(() => users.id, { onDelete: "restrict" }),
    processingStartedAt: timestamptz("processing_started_at"),
    processedAt: timestamptz("processed_at"),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("withdrawals_idempotency_unique").on(table.idempotencyKey),
    index("withdrawals_status_created_idx").on(table.status, table.createdAt),
    index("withdrawals_user_created_idx").on(table.userId, table.createdAt.desc()),
    check("withdrawals_amount_positive", sql`${table.amount} > 0`),
    check("withdrawals_net_positive", sql`${table.netAmount} > 0`),
    check("withdrawals_net_consistent", sql`${table.netAmount} = ${table.amount} - ${table.adminFee}`),
  ],
);

export const reconciliationRuns = pgTable(
  "reconciliation_runs",
  {
    id: id(),
    runAt: timestamptz("run_at").notNull().defaultNow(),
    status: reconciliationStatusEnum("status").notNull(),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull(),
    mismatches: jsonb("mismatches").$type<Array<Record<string, unknown>>>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("reconciliation_runs_run_at_idx").on(table.runAt.desc())],
);

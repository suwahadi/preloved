import { toWibIso } from "@preloved/shared";
import { sql } from "drizzle-orm";
import { db } from "../../db/client";
import { reconciliationRuns } from "../../db/schema";
import { logger } from "../../lib/logger";
import { now } from "../../lib/time/clock";
import { alertAdmins } from "../notifications/service";
import type { ReconciliationRun } from "./schemas";

type Mismatch = Record<string, unknown> & { check: string };

async function rows<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  return (await db.execute(query)) as unknown as T[];
}

async function walletBalanceMismatches(): Promise<Mismatch[]> {
  const found = await rows<{
    user_id: string;
    bucket: string;
    stored: string;
    ledger_sum: string;
    last_balance: string | null;
  }>(sql`
    with buckets as (
      select user_id, 'pending'::wallet_bucket as bucket, pending_balance as stored from wallets
      union all select user_id, 'available'::wallet_bucket, available_balance from wallets
      union all select user_id, 'locked'::wallet_bucket, locked_balance from wallets
    ),
    sums as (
      select user_id, bucket,
        sum(case when direction = 'credit' then amount else -amount end) as ledger_sum
      from wallet_ledger_entries group by user_id, bucket
    ),
    last_entries as (
      select distinct on (user_id, bucket) user_id, bucket, balance_after
      from wallet_ledger_entries
      order by user_id, bucket, created_at desc, id desc
    )
    select b.user_id, b.bucket, b.stored, coalesce(s.ledger_sum, 0) as ledger_sum, l.balance_after as last_balance
    from buckets b
    left join sums s on s.user_id = b.user_id and s.bucket = b.bucket
    left join last_entries l on l.user_id = b.user_id and l.bucket = b.bucket
    where b.stored <> coalesce(s.ledger_sum, 0)
      or b.stored <> coalesce(l.balance_after, 0)
      or b.stored < 0
  `);
  return found.map((row) => ({
    check: "wallet_balance",
    user_id: row.user_id,
    bucket: row.bucket,
    stored: Number(row.stored),
    ledger_sum: Number(row.ledger_sum),
    last_balance: row.last_balance === null ? null : Number(row.last_balance),
  }));
}

async function pendingTotals(): Promise<{ wallets: number; escrow: number }> {
  const [result] = await rows<{ wallets: string; escrow: string }>(sql`
    select
      (select coalesce(sum(pending_balance), 0) from wallets) as wallets,
      (select coalesce(sum(total_amount), 0) from orders where status in ('paid', 'shipped', 'disputed')) as escrow
  `);
  return { wallets: Number(result?.wallets ?? 0), escrow: Number(result?.escrow ?? 0) };
}

async function completedOrderMismatches(): Promise<Mismatch[]> {
  const found = await rows<{
    order_number: string;
    releases: number;
    fees: number;
    expected_fees: number;
  }>(sql`
    select o.order_number,
      count(*) filter (where e.entry_type = 'escrow_release')::int as releases,
      count(*) filter (where e.entry_type = 'platform_fee')::int as fees,
      (case when o.platform_fee_amount > 0 then 1 else 0 end)::int as expected_fees
    from orders o
    left join wallet_ledger_entries e on e.reference_type = 'order' and e.reference_id = o.id
      and e.user_id = o.seller_id and e.entry_type in ('escrow_release', 'platform_fee')
    where o.status = 'completed'
    group by o.id
    having count(*) filter (where e.entry_type = 'escrow_release') <> 2
      or count(*) filter (where e.entry_type = 'platform_fee') <> (case when o.platform_fee_amount > 0 then 1 else 0 end)
  `);
  return found.map((row) => ({ check: "completed_order_entries", ...row }));
}

async function withdrawalMismatches(): Promise<{ mismatches: Mismatch[]; locked: number; active: number }> {
  const missing = await rows<{ id: string; status: string }>(sql`
    select w.id, w.status from withdrawals w
    where w.status in ('requested', 'processing')
      and not exists (
        select 1 from wallet_ledger_entries e
        where e.reference_type = 'withdrawal' and e.reference_id = w.id and e.entry_type = 'withdrawal_lock'
          and e.bucket = 'locked' and e.direction = 'credit'
      )
  `);
  const [totals] = await rows<{ locked: string; active: string }>(sql`
    select
      (select coalesce(sum(locked_balance), 0) from wallets) as locked,
      (select coalesce(sum(amount), 0) from withdrawals where status in ('requested', 'processing')) as active
  `);
  return {
    mismatches: missing.map((row) => ({
      check: "withdrawal_lock_missing",
      withdrawal_id: row.id,
      status: row.status,
    })),
    locked: Number(totals?.locked ?? 0),
    active: Number(totals?.active ?? 0),
  };
}

export function presentRun(row: typeof reconciliationRuns.$inferSelect): ReconciliationRun {
  return {
    id: row.id,
    run_at: toWibIso(row.runAt),
    status: row.status,
    summary: row.summary,
    mismatches: row.mismatches,
  };
}

export async function runWalletReconciliation(): Promise<ReconciliationRun> {
  const at = now();
  let status: "ok" | "mismatch" | "error" = "ok";
  let summary: Record<string, unknown> = {};
  let mismatches: Mismatch[] = [];
  try {
    const balances = await walletBalanceMismatches();
    const pending = await pendingTotals();
    const completed = await completedOrderMismatches();
    const withdrawalsCheck = await withdrawalMismatches();
    mismatches = [...balances, ...completed, ...withdrawalsCheck.mismatches];
    if (pending.wallets !== pending.escrow) {
      mismatches.push({ check: "pending_total", wallets: pending.wallets, escrow: pending.escrow });
    }
    if (withdrawalsCheck.locked !== withdrawalsCheck.active) {
      mismatches.push({
        check: "locked_total",
        wallets: withdrawalsCheck.locked,
        active_withdrawals: withdrawalsCheck.active,
      });
    }
    summary = {
      pending_total: pending.wallets,
      escrow_total: pending.escrow,
      locked_total: withdrawalsCheck.locked,
      active_withdrawals_total: withdrawalsCheck.active,
      mismatch_count: mismatches.length,
    };
    status = mismatches.length > 0 ? "mismatch" : "ok";
  } catch (error) {
    status = "error";
    summary = { error: error instanceof Error ? error.message : String(error) };
    logger.error("wallet_reconcile_failed", summary);
  }
  const [row] = await db
    .insert(reconciliationRuns)
    .values({ runAt: at, status, summary, mismatches: mismatches.slice(0, 500), createdAt: at })
    .returning();
  if (!row) throw new Error("reconciliation insert failed");
  if (status !== "ok") {
    await alertAdmins(
      status === "mismatch" ? "Rekonsiliasi wallet tidak cocok" : "Rekonsiliasi wallet gagal",
      status === "mismatch"
        ? `Ditemukan ${mismatches.length} ketidakcocokan saldo. Periksa hasil rekonsiliasi.`
        : "Job rekonsiliasi wallet gagal dijalankan. Periksa log server.",
      "/admin/reconciliation",
    );
  }
  logger.info("wallet_reconcile", { status, mismatches: mismatches.length });
  return presentRun(row);
}

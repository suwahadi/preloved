import { addDays, toWibIso } from "@preloved/shared";
import { getSqlClient } from "../../db/client";
import { CSV_BOM, type CsvValue, csvLine } from "../../lib/csv";
import { fieldError } from "../../lib/errors";
import { writeAuditLog } from "../admin/audit";
import type { ExportQuery, ExportType } from "./schemas";

export type AdminActor = { adminId: string; ipAddress: string; userAgent: string | null };

type Row = Record<string, unknown>;

const BATCH_SIZE = 500;
const MAX_RANGE_DAYS = 366;
const WIB_START = "T00:00:00+07:00";

function wibStart(date: string): Date {
  const value = new Date(`${date}${WIB_START}`);
  if (Number.isNaN(value.getTime())) throw fieldError("from", "Tanggal tidak valid.");
  return value;
}

export function exportRange(query: ExportQuery): { from: Date; to: Date } {
  const from = wibStart(query.from);
  const to = addDays(wibStart(query.to), 1);
  if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
    throw fieldError("to", `Rentang maksimal ${MAX_RANGE_DAYS} hari.`);
  }
  return { from, to };
}

function time(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return toWibIso(value instanceof Date ? value : String(value));
}

function text(value: unknown): CsvValue {
  if (value === null || value === undefined) return null;
  return typeof value === "number" ? value : String(value);
}

type ExportDefinition = {
  header: string[];
  query: (from: string, to: string) => AsyncIterable<Row[]>;
  row: (row: Row) => CsvValue[];
};

const definitions: Record<ExportType, ExportDefinition> = {
  orders: {
    header: [
      "order_number",
      "created_at",
      "paid_at",
      "status",
      "buyer_email",
      "seller_email",
      "product_title",
      "item_price",
      "shipping_cost",
      "total_amount",
      "platform_fee_amount",
      "seller_net_amount",
      "courier_code",
      "tracking_number",
      "completed_at",
      "cancelled_at",
      "cancel_reason",
      "refunded_at",
    ],
    query: (from, to) =>
      getSqlClient()`
      select o.order_number, o.created_at, o.paid_at, o.status, b.email as buyer_email, s.email as seller_email,
        o.product_snapshot->>'title' as product_title, o.item_price, o.shipping_cost, o.total_amount,
        o.platform_fee_amount, o.seller_net_amount, o.courier_code, o.tracking_number, o.completed_at,
        o.cancelled_at, o.cancel_reason, o.refunded_at
      from orders o join users b on b.id = o.buyer_id join users s on s.id = o.seller_id
      where o.created_at >= ${from}::timestamptz and o.created_at < ${to}::timestamptz
      order by o.created_at, o.id
    `.cursor(BATCH_SIZE),
    row: (row) => [
      text(row.order_number),
      time(row.created_at),
      time(row.paid_at),
      text(row.status),
      text(row.buyer_email),
      text(row.seller_email),
      text(row.product_title),
      Number(row.item_price),
      Number(row.shipping_cost),
      Number(row.total_amount),
      Number(row.platform_fee_amount),
      Number(row.seller_net_amount),
      text(row.courier_code),
      text(row.tracking_number),
      time(row.completed_at),
      time(row.cancelled_at),
      text(row.cancel_reason),
      time(row.refunded_at),
    ],
  },
  ledger: {
    header: [
      "id",
      "created_at",
      "user_id",
      "user_email",
      "bucket",
      "direction",
      "amount",
      "balance_after",
      "entry_type",
      "reference_type",
      "reference_id",
      "description",
    ],
    query: (from, to) =>
      getSqlClient()`
      select e.id, e.created_at, e.user_id, u.email as user_email, e.bucket, e.direction, e.amount,
        e.balance_after, e.entry_type, e.reference_type, e.reference_id, e.description
      from wallet_ledger_entries e join users u on u.id = e.user_id
      where e.created_at >= ${from}::timestamptz and e.created_at < ${to}::timestamptz
      order by e.created_at, e.id
    `.cursor(BATCH_SIZE),
    row: (row) => [
      text(row.id),
      time(row.created_at),
      text(row.user_id),
      text(row.user_email),
      text(row.bucket),
      text(row.direction),
      Number(row.amount),
      Number(row.balance_after),
      text(row.entry_type),
      text(row.reference_type),
      text(row.reference_id),
      text(row.description),
    ],
  },
  withdrawals: {
    header: [
      "id",
      "created_at",
      "user_email",
      "status",
      "amount",
      "admin_fee",
      "net_amount",
      "bank_name",
      "account_holder_name",
      "account_number",
      "processed_at",
      "rejection_reason",
    ],
    query: (from, to) =>
      getSqlClient()`
      select w.id, w.created_at, u.email as user_email, w.status, w.amount, w.admin_fee, w.net_amount,
        w.bank_account_snapshot->>'bank_name' as bank_name,
        w.bank_account_snapshot->>'account_holder_name' as account_holder_name,
        w.bank_account_snapshot->>'account_number_last4' as account_number_last4,
        w.processed_at, w.rejection_reason
      from withdrawals w join users u on u.id = w.user_id
      where w.created_at >= ${from}::timestamptz and w.created_at < ${to}::timestamptz
      order by w.created_at, w.id
    `.cursor(BATCH_SIZE),
    row: (row) => [
      text(row.id),
      time(row.created_at),
      text(row.user_email),
      text(row.status),
      Number(row.amount),
      Number(row.admin_fee),
      Number(row.net_amount),
      text(row.bank_name),
      text(row.account_holder_name),
      `****${String(row.account_number_last4 ?? "")}`,
      time(row.processed_at),
      text(row.rejection_reason),
    ],
  },
};

function csvStream(definition: ExportDefinition, from: Date, to: Date): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator = definition.query(from.toISOString(), to.toISOString())[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(CSV_BOM + csvLine(definition.header)));
    },
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(next.value.map((row) => csvLine(definition.row(row))).join("")));
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

export async function exportCsv(
  actor: AdminActor,
  type: ExportType,
  query: ExportQuery,
): Promise<{ filename: string; stream: ReadableStream<Uint8Array> }> {
  const { from, to } = exportRange(query);
  await writeAuditLog({
    ...actor,
    action: "export.download",
    targetType: "export",
    after: { type, from: query.from, to: query.to },
  });
  return {
    filename: `${type}_${query.from}_${query.to}.csv`,
    stream: csvStream(definitions[type], from, to),
  };
}

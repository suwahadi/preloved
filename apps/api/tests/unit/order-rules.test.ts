import { describe, expect, test } from "bun:test";
import {
  midtransSignature,
  midtransTime,
  parseGrossAmount,
  verifyNotificationSignature,
} from "../../src/lib/payments/midtrans";
import { parseSettlementTime } from "../../src/modules/orders/payments";
import {
  calculatePlatformFee,
  canTransition,
  generateOrderNumber,
  invoicePaymentState,
  isPaidStatus,
  ORDER_NUMBER_PATTERN,
} from "../../src/modules/orders/rules";
import { applyEntry, ledgerIdempotencyKey } from "../../src/modules/wallet/ledger";

describe("invoicePaymentState", () => {
  test("maps every order status to paid, unpaid, or void", () => {
    expect(invoicePaymentState("pending_payment")).toBe("unpaid");
    for (const status of [
      "paid",
      "shipped",
      "disputed",
      "completed",
      "refunded",
      "partially_refunded",
    ] as const) {
      expect(invoicePaymentState(status)).toBe("paid");
    }
    for (const status of ["expired", "cancelled", "late_paid"] as const) {
      expect(invoicePaymentState(status)).toBe("void");
    }
  });
});

describe("calculatePlatformFee", () => {
  test("rounds half up and applies flat fee and cap", () => {
    expect(calculatePlatformFee(200_000, { percent: 5, flatIdr: 0, maxIdr: 50_000 })).toBe(10_000);
    expect(calculatePlatformFee(10_010, { percent: 5, flatIdr: 0, maxIdr: null })).toBe(501);
    expect(calculatePlatformFee(10_009, { percent: 5, flatIdr: 0, maxIdr: null })).toBe(500);
    expect(calculatePlatformFee(99_999, { percent: 2.5, flatIdr: 1_000, maxIdr: null })).toBe(3_500);
    expect(calculatePlatformFee(5_000_000, { percent: 5, flatIdr: 0, maxIdr: 50_000 })).toBe(50_000);
    expect(calculatePlatformFee(0, { percent: 5, flatIdr: 500, maxIdr: 50_000 })).toBe(500);
    expect(calculatePlatformFee(123_456, { percent: 0, flatIdr: 0, maxIdr: null })).toBe(0);
  });
});

describe("order state machine", () => {
  test("allows only documented transitions", () => {
    expect(canTransition("pending_payment", "paid")).toBe(true);
    expect(canTransition("expired", "late_paid")).toBe(true);
    expect(canTransition("paid", "shipped")).toBe(true);
    expect(canTransition("shipped", "completed")).toBe(true);
    expect(canTransition("pending_payment", "shipped")).toBe(false);
    expect(canTransition("completed", "cancelled")).toBe(false);
    expect(canTransition("shipped", "cancelled")).toBe(false);
    expect(canTransition("late_paid", "paid")).toBe(false);
  });
});

describe("order number", () => {
  test("uses the WIB date and base32 suffix", () => {
    const number = generateOrderNumber(
      new Date("2026-12-31T18:30:00Z"),
      new Uint8Array([0, 1, 2, 31, 32, 63]),
    );
    expect(number).toBe("ORD-270101-ABC7A7");
    expect(ORDER_NUMBER_PATTERN.test(number)).toBe(true);
  });
});

describe("midtrans helpers", () => {
  test("verifies signatures in constant time and rejects tampering", () => {
    const payload = {
      order_id: "ORD-261209-ABCDEF",
      status_code: "200",
      gross_amount: "220000.00",
      signature_key: midtransSignature("ORD-261209-ABCDEF", "200", "220000.00", "server-key"),
    };
    expect(verifyNotificationSignature(payload, "server-key")).toBe(true);
    expect(verifyNotificationSignature({ ...payload, gross_amount: "1.00" }, "server-key")).toBe(false);
    expect(verifyNotificationSignature(payload, "")).toBe(false);
    expect(verifyNotificationSignature({ order_id: 1 }, "server-key")).toBe(false);
  });

  test("parses gross amounts strictly", () => {
    expect(parseGrossAmount("220000.00")).toBe(220_000);
    expect(parseGrossAmount("220000")).toBe(220_000);
    expect(parseGrossAmount("220000.50")).toBeNull();
    expect(parseGrossAmount("-1")).toBeNull();
    expect(parseGrossAmount("abc")).toBeNull();
  });

  test("formats and parses WIB timestamps", () => {
    expect(midtransTime(new Date("2026-12-09T03:04:05Z"))).toBe("2026-12-09 10:04:05 +0700");
    expect(parseSettlementTime("2026-12-09 10:04:05")?.toISOString()).toBe("2026-12-09T03:04:05.000Z");
    expect(parseSettlementTime("bad")).toBeNull();
    expect(parseSettlementTime(null)).toBeNull();
  });

  test("treats only settlement or accepted capture as paid", () => {
    expect(isPaidStatus("settlement", null)).toBe(true);
    expect(isPaidStatus("capture", "accept")).toBe(true);
    expect(isPaidStatus("capture", "challenge")).toBe(false);
    expect(isPaidStatus("pending", null)).toBe(false);
  });
});

describe("ledger helpers", () => {
  test("builds deterministic idempotency keys and applies entries per bucket", () => {
    const entry = {
      userId: "u1",
      bucket: "pending" as const,
      direction: "credit" as const,
      amount: 1_000,
      entryType: "escrow_hold" as const,
      referenceType: "order" as const,
      referenceId: "o1",
      description: "x",
    };
    expect(ledgerIdempotencyKey(entry)).toBe("escrow_hold:order:o1:u1:pending:credit");
    const balances = applyEntry({ pending: 0, available: 500, locked: 0 }, entry);
    expect(balances).toEqual({ pending: 1_000, available: 500, locked: 0 });
    expect(applyEntry(balances, { ...entry, bucket: "available", direction: "debit", amount: 200 })).toEqual({
      pending: 1_000,
      available: 300,
      locked: 0,
    });
  });
});

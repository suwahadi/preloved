import {
  midtransSignature,
  type PaymentGateway,
  type PaymentStatus,
  type SnapRequest,
  type SnapResult,
} from "../../src/lib/payments/midtrans";

export const TEST_SERVER_KEY = "SB-Mid-server-test";

export class FakePaymentGateway implements PaymentGateway {
  readonly snapRequests: SnapRequest[] = [];
  readonly statuses = new Map<string, PaymentStatus>();
  readonly cancelled: string[] = [];
  failSnap = false;
  failStatus = false;
  statusCalls = 0;

  async createSnap(request: SnapRequest): Promise<SnapResult> {
    this.snapRequests.push(request);
    if (this.failSnap) throw new Error("snap unavailable");
    return {
      token: `snap-${request.orderNumber}`,
      redirectUrl: `https://app.sandbox.midtrans.test/snap/v2/vtweb/${request.orderNumber}`,
    };
  }

  async getStatus(orderNumber: string): Promise<PaymentStatus | null> {
    this.statusCalls += 1;
    if (this.failStatus) throw new Error("status api down");
    return this.statuses.get(orderNumber) ?? null;
  }

  async cancel(orderNumber: string): Promise<void> {
    this.cancelled.push(orderNumber);
  }

  setStatus(
    orderNumber: string,
    transactionStatus: string,
    grossAmount: number | string,
    options: { fraudStatus?: string | null; settlementTime?: string | null; transactionId?: string } = {},
  ): PaymentStatus {
    const status: PaymentStatus = {
      orderNumber,
      transactionId: options.transactionId ?? `tx-${orderNumber}`,
      transactionStatus,
      fraudStatus: options.fraudStatus ?? (transactionStatus === "capture" ? "accept" : null),
      statusCode: transactionStatus === "settlement" || transactionStatus === "capture" ? "200" : "201",
      grossAmount: typeof grossAmount === "number" ? `${grossAmount}.00` : grossAmount,
      paymentType: "bank_transfer",
      settlementTime: options.settlementTime ?? null,
    };
    this.statuses.set(orderNumber, status);
    return status;
  }
}

export function signedNotification(
  status: PaymentStatus,
  serverKey = TEST_SERVER_KEY,
): Record<string, unknown> {
  return {
    order_id: status.orderNumber,
    transaction_id: status.transactionId,
    transaction_status: status.transactionStatus,
    fraud_status: status.fraudStatus,
    status_code: status.statusCode,
    gross_amount: status.grossAmount,
    payment_type: status.paymentType,
    signature_key: midtransSignature(status.orderNumber, status.statusCode, status.grossAmount, serverKey),
  };
}

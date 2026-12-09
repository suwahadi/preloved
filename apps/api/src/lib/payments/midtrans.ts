import { getEnv } from "../../config/env";
import { constantTimeEqual, sha512Hex } from "../crypto";
import { AppError } from "../errors";
import { logger } from "../logger";

export type SnapRequest = {
  orderNumber: string;
  grossAmount: number;
  items: Array<{ id: string; name: string; price: number; quantity: number }>;
  customer: { name: string; email: string };
  startTime: Date;
  durationMinutes: number;
  finishUrl: string;
};

export type SnapResult = { token: string; redirectUrl: string };

export type PaymentStatus = {
  orderNumber: string;
  transactionId: string | null;
  transactionStatus: string;
  fraudStatus: string | null;
  statusCode: string;
  grossAmount: string;
  paymentType: string | null;
  settlementTime: string | null;
};

export interface PaymentGateway {
  createSnap(request: SnapRequest): Promise<SnapResult>;
  getStatus(orderNumber: string): Promise<PaymentStatus | null>;
  cancel(orderNumber: string): Promise<void>;
}

const REQUEST_TIMEOUT_MS = 15_000;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function midtransTime(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60_000);
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())} +0700`;
}

export function midtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
): string {
  return sha512Hex(`${orderId}${statusCode}${grossAmount}${serverKey}`);
}

export function verifyNotificationSignature(payload: Record<string, unknown>, serverKey: string): boolean {
  const orderId = payload.order_id;
  const statusCode = payload.status_code;
  const grossAmount = payload.gross_amount;
  const signature = payload.signature_key;
  if (
    typeof orderId !== "string" ||
    typeof statusCode !== "string" ||
    typeof grossAmount !== "string" ||
    typeof signature !== "string" ||
    serverKey.length === 0
  ) {
    return false;
  }
  return constantTimeEqual(midtransSignature(orderId, statusCode, grossAmount, serverKey), signature);
}

export function parseGrossAmount(value: string): number | null {
  const match = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match?.[1]) return null;
  if (match[2] && Number(match[2]) !== 0) return null;
  return Number(match[1]);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function toPaymentStatus(body: Record<string, unknown>): PaymentStatus | null {
  const statusCode = stringOrNull(body.status_code);
  const transactionStatus = stringOrNull(body.transaction_status);
  const orderNumber = stringOrNull(body.order_id);
  if (!statusCode || !transactionStatus || !orderNumber) return null;
  return {
    orderNumber,
    transactionId: stringOrNull(body.transaction_id),
    transactionStatus,
    fraudStatus: stringOrNull(body.fraud_status),
    statusCode,
    grossAmount: stringOrNull(body.gross_amount) ?? "0",
    paymentType: stringOrNull(body.payment_type),
    settlementTime: stringOrNull(body.settlement_time),
  };
}

export class MidtransGateway implements PaymentGateway {
  constructor(
    private readonly serverKey: string,
    private readonly production: boolean,
    private readonly baseUrls: { snap?: string | undefined; api?: string | undefined } = {},
  ) {}

  private get snapBase(): string {
    if (this.baseUrls.snap) return this.baseUrls.snap.replace(/\/+$/, "");
    return this.production ? "https://app.midtrans.com" : "https://app.sandbox.midtrans.com";
  }

  private get apiBase(): string {
    if (this.baseUrls.api) return this.baseUrls.api.replace(/\/+$/, "");
    return this.production ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
  }

  private async call(
    url: string,
    init: RequestInit,
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const response = await fetch(url, {
      ...init,
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Basic ${Buffer.from(`${this.serverKey}:`).toString("base64")}`,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
    let body: Record<string, unknown> = {};
    try {
      body = text.length > 0 ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      body = {};
    }
    return { status: response.status, body };
  }

  async createSnap(request: SnapRequest): Promise<SnapResult> {
    const { status, body } = await this.call(`${this.snapBase}/snap/v1/transactions`, {
      method: "POST",
      body: JSON.stringify({
        transaction_details: { order_id: request.orderNumber, gross_amount: request.grossAmount },
        item_details: request.items,
        customer_details: { first_name: request.customer.name.slice(0, 50), email: request.customer.email },
        expiry: {
          start_time: midtransTime(request.startTime),
          unit: "minute",
          duration: request.durationMinutes,
        },
        callbacks: { finish: request.finishUrl },
      }),
    });
    const token = stringOrNull(body.token);
    const redirectUrl = stringOrNull(body.redirect_url);
    if (status >= 300 || !token || !redirectUrl) {
      logger.error("midtrans_snap_failed", { status, order_number: request.orderNumber });
      throw new AppError("PAYMENT_PROVIDER_ERROR", 502);
    }
    return { token, redirectUrl };
  }

  async getStatus(orderNumber: string): Promise<PaymentStatus | null> {
    const { status, body } = await this.call(`${this.apiBase}/v2/${encodeURIComponent(orderNumber)}/status`, {
      method: "GET",
    });
    if (status === 404 || body.status_code === "404") return null;
    if (status >= 300) throw new Error(`midtrans status api failed: ${status}`);
    const parsed = toPaymentStatus(body);
    if (!parsed) throw new Error("midtrans status api returned an unexpected body");
    return parsed;
  }

  async cancel(orderNumber: string): Promise<void> {
    const { status, body } = await this.call(`${this.apiBase}/v2/${encodeURIComponent(orderNumber)}/cancel`, {
      method: "POST",
    });
    if (status >= 300 && status !== 404 && body.status_code !== "404") {
      logger.warn("midtrans_cancel_failed", { status, order_number: orderNumber });
    }
  }
}

class UnconfiguredGateway implements PaymentGateway {
  async createSnap(): Promise<SnapResult> {
    logger.error("midtrans_not_configured");
    throw new AppError("PAYMENT_PROVIDER_ERROR", 502);
  }
  async getStatus(): Promise<PaymentStatus | null> {
    throw new Error("midtrans is not configured");
  }
  async cancel(): Promise<void> {}
}

let gateway: PaymentGateway | undefined;

export function paymentGateway(): PaymentGateway {
  if (!gateway) {
    const env = getEnv();
    gateway = env.MIDTRANS_SERVER_KEY
      ? new MidtransGateway(env.MIDTRANS_SERVER_KEY, env.MIDTRANS_IS_PRODUCTION, {
          snap: env.MIDTRANS_SNAP_URL,
          api: env.MIDTRANS_API_URL,
        })
      : new UnconfiguredGateway();
  }
  return gateway;
}

export function setPaymentGateway(next: PaymentGateway | undefined): void {
  gateway = next;
}

export function midtransServerKey(): string {
  return getEnv().MIDTRANS_SERVER_KEY ?? "";
}

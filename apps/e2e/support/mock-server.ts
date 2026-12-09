import { createHash } from "node:crypto";
import { midtransServerKey, ports, urls } from "./config";

type StoredObject = { body: Uint8Array<ArrayBuffer>; contentType: string; modifiedAt: Date };

type MidtransTransaction = {
  orderId: string;
  grossAmount: string;
  status: "pending" | "settlement" | "cancel" | "expire";
  transactionId: string;
  settlementTime: string | null;
};

export type CapturedEmail = { to: string; subject: string; html: string; text: string; sentAt: string };

const objects = new Map<string, StoredObject>();
const transactions = new Map<string, MidtransTransaction>();
const emails: CapturedEmail[] = [];

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function listObjects(bucket: string, query: URLSearchParams): Response {
  const prefix = query.get("prefix") ?? "";
  const bucketPrefix = `${bucket}/`;
  const contents = [...objects.entries()]
    .filter(([key]) => key.startsWith(bucketPrefix + prefix))
    .map(
      ([key, value]) =>
        `<Contents><Key>${xmlEscape(key.slice(bucketPrefix.length))}</Key><Size>${value.body.byteLength}</Size><LastModified>${value.modifiedAt.toISOString()}</LastModified></Contents>`,
    )
    .join("");
  const body = `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${xmlEscape(bucket)}</Name><Prefix>${xmlEscape(prefix)}</Prefix><IsTruncated>false</IsTruncated>${contents}</ListBucketResult>`;
  return new Response(body, { headers: { "content-type": "application/xml" } });
}

async function handleStorage(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  const slash = path.indexOf("/");
  if (slash === -1) {
    if (request.method === "GET" && path.length > 0) return listObjects(path, url.searchParams);
    return new Response(null, { status: 404 });
  }
  const stored = objects.get(path);
  switch (request.method) {
    case "PUT": {
      const body = new Uint8Array(await request.arrayBuffer());
      objects.set(path, {
        body,
        contentType: request.headers.get("content-type") ?? "application/octet-stream",
        modifiedAt: new Date(),
      });
      return new Response(null, { status: 200, headers: { etag: '"e2e"' } });
    }
    case "HEAD":
      if (!stored) return new Response(null, { status: 404 });
      return new Response(null, {
        headers: {
          "content-length": String(stored.body.byteLength),
          "content-type": stored.contentType,
          etag: '"e2e"',
          "last-modified": stored.modifiedAt.toUTCString(),
        },
      });
    case "GET":
      if (!stored) return new Response("not found", { status: 404 });
      return new Response(stored.body, {
        headers: {
          "content-type": stored.contentType,
          "cache-control": "public, max-age=60",
          "access-control-allow-origin": "*",
        },
      });
    case "DELETE":
      objects.delete(path);
      return new Response(null, { status: 204 });
    default:
      return new Response(null, { status: 405 });
  }
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function statusBody(transaction: MidtransTransaction): Record<string, string | null> {
  const statusCode =
    transaction.status === "settlement" ? "200" : transaction.status === "pending" ? "201" : "202";
  return {
    status_code: statusCode,
    transaction_status: transaction.status,
    order_id: transaction.orderId,
    gross_amount: transaction.grossAmount,
    transaction_id: transaction.transactionId,
    payment_type: "bank_transfer",
    fraud_status: "accept",
    settlement_time: transaction.settlementTime,
  };
}

async function notifyApi(transaction: MidtransTransaction): Promise<Response> {
  const body = statusBody(transaction);
  const signature = createHash("sha512")
    .update(`${transaction.orderId}${body.status_code}${transaction.grossAmount}${midtransServerKey}`)
    .digest("hex");
  return fetch(`${urls.api}/api/v1/webhooks/midtrans`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, signature_key: signature }),
  });
}

async function handleMocks(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/health") return json({ ok: true });

  if (request.method === "POST" && path === "/snap/v1/transactions") {
    const body = (await request.json()) as {
      transaction_details: { order_id: string; gross_amount: number };
    };
    const orderId = body.transaction_details.order_id;
    transactions.set(orderId, {
      orderId,
      grossAmount: `${body.transaction_details.gross_amount}.00`,
      status: "pending",
      transactionId: crypto.randomUUID(),
      settlementTime: null,
    });
    return json({ token: `e2e-${orderId}`, redirect_url: `${urls.mocks}/snap/${orderId}` }, 201);
  }

  const statusMatch = /^\/v2\/([^/]+)\/(status|cancel)$/.exec(path);
  if (statusMatch?.[1]) {
    const transaction = transactions.get(decodeURIComponent(statusMatch[1]));
    if (!transaction) return json({ status_code: "404", status_message: "not found" }, 404);
    if (statusMatch[2] === "cancel" && request.method === "POST" && transaction.status === "pending") {
      transaction.status = "cancel";
    }
    return json(statusBody(transaction));
  }

  const settleMatch = /^\/e2e\/midtrans\/settle\/([^/]+)$/.exec(path);
  if (request.method === "POST" && settleMatch?.[1]) {
    const transaction = transactions.get(decodeURIComponent(settleMatch[1]));
    if (!transaction) return json({ error: "unknown order" }, 404);
    transaction.status = "settlement";
    transaction.settlementTime = new Date().toISOString();
    const response = await notifyApi(transaction);
    return json({ webhook_status: response.status, body: await response.json().catch(() => null) });
  }

  if (request.method === "POST" && path === "/v3/smtp/email") {
    const body = (await request.json()) as {
      to: Array<{ email: string }>;
      subject: string;
      htmlContent: string;
      textContent: string;
    };
    for (const recipient of body.to) {
      emails.push({
        to: recipient.email.toLowerCase(),
        subject: body.subject,
        html: body.htmlContent,
        text: body.textContent,
        sentAt: new Date().toISOString(),
      });
    }
    return json({ messageId: `<e2e-${emails.length}@mock>` }, 201);
  }

  if (request.method === "GET" && path === "/e2e/emails") {
    const to = url.searchParams.get("to")?.toLowerCase();
    return json(to ? emails.filter((email) => email.to === to) : emails);
  }

  return json({ error: "not found" }, 404);
}

export function startMockServers(): { stop: () => void } {
  const storage = Bun.serve({ port: ports.storage, hostname: "127.0.0.1", fetch: handleStorage });
  const mocks = Bun.serve({ port: ports.mocks, hostname: "127.0.0.1", fetch: handleMocks });
  return {
    stop: () => {
      storage.stop(true);
      mocks.stop(true);
    },
  };
}

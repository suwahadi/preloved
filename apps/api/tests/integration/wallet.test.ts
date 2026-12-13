import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { setEnvForTesting } from "../../src/config/env";
import type { BankAccountSnapshot } from "../../src/db/schema";
import { eventHub } from "../../src/lib/events/hub";
import { setPaymentGateway } from "../../src/lib/payments/midtrans";
import { advanceClockForTesting } from "../../src/lib/time/clock";
import { openAccountNumber, openSnapshotAccountNumber } from "../../src/modules/bank-accounts/crypto";
import { reencryptBankData } from "../../src/modules/bank-accounts/reencrypt";
import { invalidateSettingsCache } from "../../src/modules/settings/service";
import * as corpus from "../fixtures/media/corpus";
import { type DataBody, type ErrorBody, makeAdmin, registerUser, type TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";
import { completedOrder, walletOf } from "../helpers/orders";
import { FakePaymentGateway } from "../helpers/payments";

let harness: Harness;
let gateway: FakePaymentGateway;

const HOUR = 60 * 60_000;

type BankAccount = {
  id: string;
  bank_name: string;
  account_number_last4: string;
  is_default: boolean;
  usable: boolean;
};
type Withdrawal = {
  id: string;
  amount: number;
  admin_fee: number;
  net_amount: number;
  status: string;
  has_proof: boolean;
  rejection_reason: string | null;
};
type Run = { status: string; mismatches: Array<{ check: string }> };

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  eventHub().reset();
  gateway = new FakePaymentGateway();
  setPaymentGateway(gateway);
});

afterAll(() => {
  setPaymentGateway(undefined);
});

async function adminClient(): Promise<TestClient> {
  const admin = await registerUser(harness, { name: "Admin Uji" });
  await makeAdmin(harness, admin.userId);
  return admin.client;
}

async function addBank(client: TestClient, accountNumber = "1234567890", bank = "bca") {
  return client.post<DataBody<BankAccount> & ErrorBody>("/api/v1/users/me/bank-accounts", {
    bank_code: bank,
    account_number: accountNumber,
    account_holder_name: "Sari Penjual",
  });
}

function withdraw(client: TestClient, body: Record<string, unknown>, key = `wd-${crypto.randomUUID()}`) {
  return client.post<DataBody<Withdrawal> & ErrorBody>("/api/v1/wallet/withdrawals", body, {
    headers: { "idempotency-key": key },
  });
}

async function reconcile(admin: TestClient): Promise<Run> {
  const response = await admin.post<DataBody<Run>>("/api/v1/admin/reconciliation-runs");
  expect(response.status).toBe(201);
  return response.body.data;
}

async function setSetting(key: string, value: unknown) {
  await harness.sql`
    insert into platform_settings (key, value, updated_at) values (${key}, ${JSON.stringify(value)}::jsonb, now())
    on conflict (key) do update set value = excluded.value
  `;
  invalidateSettingsCache();
}

describe("bank accounts", () => {
  test("encrypts numbers, blocks duplicates, resets cooldown on edit", async () => {
    const user = await registerUser(harness);
    const created = await addBank(user.client, "0123-456-789");
    expect(created.status).toBe(201);
    expect(created.body.data.account_number_last4).toBe("6789");
    expect(created.body.data.is_default).toBe(true);
    expect(created.body.data.usable).toBe(false);

    const [stored] = await harness.sql<Array<{ encrypted: Buffer; last4: string }>>`
      select account_number_encrypted as encrypted, account_number_last4 as last4 from bank_accounts
    `;
    expect(Buffer.from(stored?.encrypted ?? []).toString("utf8")).not.toContain("0123456789");

    const duplicate = await addBank(user.client, "0123456789");
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("BANK_ACCOUNT_EXISTS");

    const second = await addBank(user.client, "9876543210", "gopay");
    expect(second.body.data.is_default).toBe(false);

    advanceClockForTesting(49 * HOUR);
    const listed = await user.client.get<DataBody<BankAccount[]>>("/api/v1/users/me/bank-accounts");
    expect(listed.body.data.every((account) => account.usable)).toBe(true);

    const madeDefault = await user.client.patch<DataBody<BankAccount>>(
      `/api/v1/users/me/bank-accounts/${second.body.data.id}`,
      { is_default: true },
    );
    expect(madeDefault.body.data.is_default).toBe(true);
    expect(madeDefault.body.data.usable).toBe(true);

    const edited = await user.client.patch<DataBody<BankAccount>>(
      `/api/v1/users/me/bank-accounts/${second.body.data.id}`,
      { account_number: "9876500000" },
    );
    expect(edited.body.data.usable).toBe(false);
    expect(edited.body.data.account_number_last4).toBe("0000");

    const removed = await user.client.delete(`/api/v1/users/me/bank-accounts/${second.body.data.id}`);
    expect(removed.status).toBe(200);
    const after = await user.client.get<DataBody<BankAccount[]>>("/api/v1/users/me/bank-accounts");
    expect(after.body.data).toHaveLength(1);
    expect(after.body.data[0]?.is_default).toBe(true);

    const emails = await harness.deliverEmails();
    expect(emails.filter((email) => email.subject.includes("Rekening")).length).toBeGreaterThanOrEqual(3);

    const unverified = await registerUser(harness, { verify: false });
    expect((await addBank(unverified.client)).status).toBe(403);
  });
});

describe("withdrawals", () => {
  test("locks funds, admin processes and completes with proof, reconciliation ok", async () => {
    const admin = await adminClient();
    const { seller } = await completedOrder(harness, gateway);
    expect(await walletOf(harness, seller.userId)).toEqual({ pending: 0, available: 210_000, locked: 0 });
    const summary =
      await seller.client.get<DataBody<{ total_earnings: number; completed_sales: number }>>(
        "/api/v1/wallet",
      );
    expect(summary.body.data).toMatchObject({ total_earnings: 210_000, completed_sales: 1 });

    const bank = await addBank(seller.client);
    const cooling = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 100_000 });
    expect(cooling.status).toBe(403);
    expect(cooling.body.error.code).toBe("BANK_ACCOUNT_COOLDOWN");

    advanceClockForTesting(49 * HOUR);
    const tooSmall = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 10_000 });
    expect(tooSmall.body.error.code).toBe("WITHDRAWAL_BELOW_MINIMUM");
    const tooMuch = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 500_000 });
    expect(tooMuch.body.error.code).toBe("INSUFFICIENT_BALANCE");

    const key = "withdraw-key-0001";
    const requested = await withdraw(
      seller.client,
      { bank_account_id: bank.body.data.id, amount: 100_000 },
      key,
    );
    expect(requested.status).toBe(201);
    expect(requested.body.data.net_amount).toBe(97_500);
    expect(await walletOf(harness, seller.userId)).toEqual({
      pending: 0,
      available: 110_000,
      locked: 100_000,
    });

    const replay = await withdraw(
      seller.client,
      { bank_account_id: bank.body.data.id, amount: 100_000 },
      key,
    );
    expect(replay.status).toBe(200);
    expect(replay.body.data.id).toBe(requested.body.data.id);
    const changed = await withdraw(
      seller.client,
      { bank_account_id: bank.body.data.id, amount: 90_000 },
      key,
    );
    expect(changed.body.error.code).toBe("IDEMPOTENCY_CONFLICT");
    const second = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 50_000 });
    expect(second.body.error.code).toBe("WITHDRAWAL_ACTIVE_EXISTS");

    const editInUse = await seller.client.patch<ErrorBody>(
      `/api/v1/users/me/bank-accounts/${bank.body.data.id}`,
      {
        account_holder_name: "Nama Lain",
      },
    );
    expect(editInUse.body.error.code).toBe("BANK_ACCOUNT_IN_USE");

    const queue = await admin.get<DataBody<Array<{ id: string; first_withdrawal_to_account: boolean }>>>(
      "/api/v1/admin/withdrawals?status=requested",
    );
    expect(queue.body.data).toHaveLength(1);
    expect(queue.body.data[0]?.first_withdrawal_to_account).toBe(true);

    const detail = await admin.get<DataBody<{ account_number: string; wallet: { locked: number } }>>(
      `/api/v1/admin/withdrawals/${requested.body.data.id}`,
    );
    expect(detail.body.data.account_number).toBe("1234567890");
    expect(detail.body.data.wallet.locked).toBe(100_000);
    const [audit] = await harness.sql<Array<{ total: number }>>`
      select count(*)::int as total from admin_audit_logs where action = 'withdrawal.view_account_number'
    `;
    expect(audit?.total).toBe(1);

    const path = `/api/v1/admin/withdrawals/${requested.body.data.id}`;
    const earlyProof = new FormData();
    earlyProof.append("file", new File([new Uint8Array(await corpus.validJpeg())], "bukti.jpg"));
    expect((await admin.request("POST", `${path}/complete`, { form: earlyProof })).status).toBe(409);

    const processing = await admin.post<DataBody<{ status: string }>>(`${path}/process`, {});
    expect(processing.body.data.status).toBe("processing");
    const verify = await admin.post(`/api/v1/admin/bank-accounts/${bank.body.data.id}/verify`, {
      reason: "Nama sesuai mutasi",
    });
    expect(verify.status).toBe(200);

    const proof = new FormData();
    proof.append(
      "file",
      new File([new Uint8Array(await corpus.validJpeg())], "bukti.jpg", { type: "image/jpeg" }),
    );
    const completed = await admin.request<DataBody<Withdrawal>>("POST", `${path}/complete`, { form: proof });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe("completed");
    expect(await walletOf(harness, seller.userId)).toEqual({ pending: 0, available: 110_000, locked: 0 });

    const history = await seller.client.get<DataBody<Withdrawal[]>>("/api/v1/wallet/withdrawals");
    expect(history.body.data[0]?.has_proof).toBe(true);
    const ledger = await seller.client.get<DataBody<Array<{ entry_type: string }>>>(
      "/api/v1/wallet/ledger?limit=3",
    );
    expect(ledger.body.data.map((entry) => entry.entry_type)).toEqual([
      "withdrawal_paid",
      "withdrawal_lock",
      "withdrawal_lock",
    ]);

    const emails = await harness.deliverEmails();
    expect(emails.filter((email) => email.subject.startsWith("Penarikan dana")).length).toBe(3);
    expect((await reconcile(admin)).status).toBe("ok");
  });

  test("rejection returns locked funds and daily limit applies", async () => {
    const admin = await adminClient();
    const { seller } = await completedOrder(harness, gateway);
    const bank = await addBank(seller.client);
    advanceClockForTesting(49 * HOUR);
    await setSetting("max_daily_withdrawal_idr", 150_000);

    const first = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 120_000 });
    expect(first.status).toBe(201);
    const rejected = await admin.post<DataBody<Withdrawal>>(
      `/api/v1/admin/withdrawals/${first.body.data.id}/reject`,
      {
        reason: "Nama pemilik rekening tidak sesuai",
      },
    );
    expect(rejected.body.data.status).toBe("rejected");
    expect(rejected.body.data.rejection_reason).toBe("Nama pemilik rekening tidak sesuai");
    expect(await walletOf(harness, seller.userId)).toEqual({ pending: 0, available: 210_000, locked: 0 });
    expect((await admin.post(`/api/v1/admin/withdrawals/${first.body.data.id}/process`, {})).status).toBe(
      409,
    );

    const allowed = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 140_000 });
    expect(allowed.status).toBe(201);
    await admin.post(`/api/v1/admin/withdrawals/${allowed.body.data.id}/reject`, {
      reason: "Uji batas harian",
    });
    const overLimit = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 60_000 });
    expect(overLimit.status).toBe(201);
    await admin.post(`/api/v1/admin/withdrawals/${overLimit.body.data.id}/reject`, {
      reason: "Uji batas harian",
    });

    await harness.sql`update withdrawals set status = 'completed' where id = ${allowed.body.data.id}`;
    const blocked = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 60_000 });
    expect(blocked.body.error.code).toBe("WITHDRAWAL_DAILY_LIMIT");
  });
});

describe("adjustments and reconciliation", () => {
  test("adjustment is idempotent and audited; reconciliation flags tampering", async () => {
    const admin = await adminClient();
    const user = await registerUser(harness);
    const path = `/api/v1/admin/wallets/${user.userId}/adjustments`;
    const body = {
      bucket: "available",
      direction: "credit",
      amount: 25_000,
      reason: "Kompensasi gangguan sistem",
    };
    const created = await admin.post<DataBody<{ wallet: { available: number } }>>(path, body, {
      headers: { "idempotency-key": "adjust-key-0001" },
    });
    expect(created.status).toBe(201);
    expect(created.body.data.wallet.available).toBe(25_000);
    const replay = await admin.post(path, body, { headers: { "idempotency-key": "adjust-key-0001" } });
    expect(replay.status).toBe(200);
    expect((await walletOf(harness, user.userId)).available).toBe(25_000);

    const overdraw = await admin.post<ErrorBody>(
      path,
      { ...body, direction: "debit", amount: 30_000 },
      { headers: { "idempotency-key": "adjust-key-0002" } },
    );
    expect(overdraw.body.error.code).toBe("INSUFFICIENT_BALANCE");
    const shortReason = await admin.post(
      path,
      { ...body, reason: "kurang" },
      {
        headers: { "idempotency-key": "adjust-key-0003" },
      },
    );
    expect(shortReason.status).toBe(422);
    expect(
      (await user.client.post(path, body, { headers: { "idempotency-key": "adjust-key-0004" } })).status,
    ).toBe(403);

    const [audit] = await harness.sql<Array<{ reason: string }>>`
      select reason from admin_audit_logs where action = 'wallet.adjust'
    `;
    expect(audit?.reason).toBe("Kompensasi gangguan sistem");
    expect((await reconcile(admin)).status).toBe("ok");

    await harness.sql`update wallets set available_balance = 99999 where user_id = ${user.userId}`;
    const run = await reconcile(admin);
    expect(run.status).toBe("mismatch");
    expect(run.mismatches.map((item) => item.check)).toContain("wallet_balance");
    await harness.queue.run("wallet.reconcile");
    const runs = await admin.get<DataBody<Run[]>>("/api/v1/admin/reconciliation-runs");
    expect(runs.body.data).toHaveLength(3);
    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject.includes("Rekonsiliasi wallet tidak cocok"))).toBe(true);
  });
});

describe("withdrawal rate limit", () => {
  test("allows five created withdrawals per day and ignores idempotent replays", async () => {
    const admin = await adminClient();
    const { seller } = await completedOrder(harness, gateway);
    const bank = await addBank(seller.client);
    advanceClockForTesting(49 * HOUR);
    const body = { bank_account_id: bank.body.data.id, amount: 50_000 };

    for (let index = 0; index < 5; index += 1) {
      const key = `wd-limit-${index}`;
      const created = await withdraw(seller.client, body, key);
      expect(created.status).toBe(201);
      if (index === 0) expect((await withdraw(seller.client, body, key)).status).toBe(200);
      const rejected = await admin.post(`/api/v1/admin/withdrawals/${created.body.data.id}/reject`, {
        reason: "Uji batas penarikan harian",
      });
      expect(rejected.status).toBe(200);
    }

    const blocked = await withdraw(seller.client, body);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
  });
});

describe("bank key rotation", () => {
  afterEach(() => {
    setEnvForTesting({});
  });

  test("re-encrypts accounts and withdrawal snapshots with the active key", async () => {
    const { seller } = await completedOrder(harness, gateway);
    const bank = await addBank(seller.client, "9876543210");
    advanceClockForTesting(49 * HOUR);
    const requested = await withdraw(seller.client, { bank_account_id: bank.body.data.id, amount: 100_000 });
    expect(requested.status).toBe(201);

    setEnvForTesting({ BANK_ENCRYPTION_ACTIVE_VERSION: "2" });
    expect(await reencryptBankData()).toEqual({ accounts: 1, withdrawals: 1, activeVersion: 2 });
    expect(await reencryptBankData()).toEqual({ accounts: 0, withdrawals: 0, activeVersion: 2 });

    setEnvForTesting({
      BANK_ENCRYPTION_KEYS: JSON.stringify({ "2": Buffer.alloc(32, 2).toString("base64") }),
      BANK_ENCRYPTION_ACTIVE_VERSION: "2",
    });
    const [account] = await harness.sql<
      Array<{ account_number_encrypted: Buffer; account_number_iv: Buffer; encryption_key_version: number }>
    >`select account_number_encrypted, account_number_iv, encryption_key_version from bank_accounts where id = ${bank.body.data.id}`;
    expect(account?.encryption_key_version).toBe(2);
    expect(
      openAccountNumber({
        accountNumberEncrypted: account?.account_number_encrypted as Buffer,
        accountNumberIv: account?.account_number_iv as Buffer,
        encryptionKeyVersion: 2,
      }),
    ).toBe("9876543210");
    const [withdrawal] = await harness.sql<Array<{ bank_account_snapshot: BankAccountSnapshot }>>`
      select bank_account_snapshot from withdrawals where id = ${requested.body.data.id}`;
    expect(withdrawal?.bank_account_snapshot.encryption_key_version).toBe(2);
    expect(openSnapshotAccountNumber(withdrawal?.bank_account_snapshot as BankAccountSnapshot)).toBe(
      "9876543210",
    );
  });
});

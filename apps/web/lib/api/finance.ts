import "server-only";
import type { InferResponseType } from "hono/client";
import { isApiError, unwrap } from "./errors";
import { publicApi, sessionApi } from "./server";

type Client = Awaited<ReturnType<typeof sessionApi>>;
export type Wallet = InferResponseType<Client["wallet"]["$get"], 200>["data"];
export type LedgerPage = InferResponseType<Client["wallet"]["ledger"]["$get"], 200>;
export type LedgerEntry = LedgerPage["data"][number];
export type WithdrawalsPage = InferResponseType<Client["wallet"]["withdrawals"]["$get"], 200>;
export type Withdrawal = WithdrawalsPage["data"][number];
export type BankAccount = InferResponseType<
  Client["users"]["me"]["bank-accounts"]["$get"],
  200
>["data"][number];
export type DisputeDetail = InferResponseType<Client["disputes"][":id"]["$get"], 200>["data"];
export type DeletionCheck = InferResponseType<Client["users"]["me"]["delete"]["$get"], 200>["data"];
export type SellerReviewsPage = InferResponseType<Client["sellers"][":username"]["reviews"]["$get"], 200>;
export type SellerProfile = InferResponseType<Client["sellers"][":username"]["$get"], 200>["data"];

export async function loadWallet(): Promise<Wallet> {
  const client = await sessionApi();
  return (await unwrap(client.wallet.$get())).data;
}

export async function loadLedger(bucket: string | null): Promise<LedgerPage> {
  const client = await sessionApi();
  const query: Record<string, string> = {};
  if (bucket) query.bucket = bucket;
  return unwrap(client.wallet.ledger.$get({ query }));
}

export async function loadWithdrawals(page: number): Promise<WithdrawalsPage> {
  const client = await sessionApi();
  return unwrap(client.wallet.withdrawals.$get({ query: { page: String(page), limit: "20" } }));
}

export async function loadBankAccounts(): Promise<BankAccount[]> {
  const client = await sessionApi();
  return (await unwrap(client.users.me["bank-accounts"].$get())).data;
}

export async function loadDispute(id: string): Promise<DisputeDetail | null> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.disputes[":id"].$get({ param: { id } }))).data;
  } catch (error) {
    if (isApiError(error) && [403, 404, 422].includes(error.status)) return null;
    throw error;
  }
}

export async function loadDeletionCheck(): Promise<DeletionCheck> {
  const client = await sessionApi();
  return (await unwrap(client.users.me.delete.$get())).data;
}

export async function loadSellerReviews(
  username: string,
  page: number,
): Promise<{ profile: SellerProfile; reviews: SellerReviewsPage } | null> {
  try {
    const [profile, reviews] = await Promise.all([
      unwrap(publicApi.sellers[":username"].$get({ param: { username } })),
      unwrap(
        publicApi.sellers[":username"].reviews.$get({
          param: { username },
          query: { page: String(page), limit: "20" },
        }),
      ),
    ]);
    return { profile: profile.data, reviews };
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}

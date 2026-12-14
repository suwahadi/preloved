import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { categoryArtwork } from "../../src/cli/seed-category-artwork";
import { seedDemoCategoryImages } from "../../src/cli/seed-category-images";
import { seedDemoOrders } from "../../src/cli/seed-demo-orders";
import { eventHub } from "../../src/lib/events/hub";
import { runWalletReconciliation } from "../../src/modules/wallet/reconcile";
import { makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { registerUser } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  eventHub().reset();
});

describe("demo category images", () => {
  test("fills only root categories without a thumbnail and is idempotent", async () => {
    const roots = await harness.sql<Array<{ id: string; slug: string }>>`
      select id, slug from categories where parent_id is null order by sort_order
    `;
    expect(roots.map((row) => row.slug).every((slug) => slug in categoryArtwork)).toBe(true);
    const kept = roots[0];
    if (!kept) throw new Error("root category missing");
    const keptMediaId = Bun.randomUUIDv7();
    await harness.sql`
      insert into media_objects (id, bucket, purpose, key_prefix, variants, width, height, status)
      values (${keptMediaId}, 'public', 'category', ${`categories/${kept.id}/${keptMediaId}`}, '{}'::jsonb, 1200, 900, 'active')
    `;
    await harness.sql`update categories set image_media_id = ${keptMediaId} where id = ${kept.id}`;

    const created = await seedDemoCategoryImages();
    expect(created).toBe(roots.length - 1);

    const rows = await harness.sql<
      Array<{ id: string; parent_id: string | null; image_media_id: string | null }>
    >`
      select id, parent_id, image_media_id from categories
    `;
    for (const row of rows) {
      if (row.parent_id) expect(row.image_media_id).toBeNull();
      else expect(row.image_media_id).not.toBeNull();
    }
    expect(rows.find((row) => row.id === kept.id)?.image_media_id).toBe(keptMediaId);
    const media = await harness.sql<
      Array<{ purpose: string; width: number; height: number; uploaded_by: string | null }>
    >`
      select purpose, width, height, uploaded_by from media_objects where id <> ${keptMediaId}
    `;
    expect(media).toHaveLength(roots.length - 1);
    for (const row of media) {
      expect(row.purpose).toBe("category");
      expect(row.uploaded_by).toBeNull();
      expect(row.width / row.height).toBeCloseTo(2.25, 2);
    }
    const keys = harness.storage.keys("public");
    expect(keys).toHaveLength((roots.length - 1) * 3);
    expect(keys.every((key) => key.startsWith("categories/") && key.endsWith(".webp"))).toBe(true);

    expect(await seedDemoCategoryImages()).toBe(0);
    expect(harness.storage.keys("public")).toHaveLength(keys.length);
  });
});

describe("demo order seed", () => {
  test("creates completed and escrow orders that reconcile", async () => {
    const seller = await makeSeller(harness);
    const buyer = await registerUser(harness, { name: "Pembeli Demo" });
    const ids = await masterIds(harness);
    const first = await publishedListing(seller.client, ids);
    const second = await publishedListing(seller.client, ids);
    const soldAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    await harness.sql`update products set status = 'sold', sold_at = ${soldAt.toISOString()}::timestamptz where id in ${harness.sql([first.id, second.id])}`;
    const sale = (product: typeof first, price: number) => ({
      productId: product.id,
      sellerId: seller.userId,
      sellerCityCode: "31.74",
      title: product.title,
      slug: product.slug,
      condition: "good",
      size: "M",
      brand: "Demo",
      category: "Kemeja",
      price,
      shippingCost: 20_000,
      soldAt,
      mediaId: null,
    });

    const created = await seedDemoOrders(
      [sale(first, 200_000), sale(second, 100_000)],
      [{ id: buyer.userId, cityCode: "31.71", name: "Pembeli" }],
    );
    expect(created).toBe(2);

    const statuses = await harness.sql<
      Array<{ status: string }>
    >`select status from orders order by total_amount desc`;
    expect(statuses.map((row) => row.status)).toEqual(["completed", "shipped"]);
    const [wallet] = await harness.sql<
      Array<{ pending_balance: string; available_balance: string }>
    >`select pending_balance, available_balance from wallets where user_id = ${seller.userId}`;
    expect(Number(wallet?.pending_balance)).toBe(120_000);
    expect(Number(wallet?.available_balance)).toBe(210_000);
    const [reviewCount] = await harness.sql<
      Array<{ count: number }>
    >`select count(*)::int as count from reviews`;
    expect(reviewCount?.count).toBe(1);
    const ledgerTimes = await harness.sql<
      Array<{ entry_type: string; created_at: Date }>
    >`select entry_type, created_at from wallet_ledger_entries where user_id = ${seller.userId} order by created_at, id`;
    const holdTimes = ledgerTimes
      .filter((row) => row.entry_type === "escrow_hold")
      .map((row) => row.created_at.getTime());
    expect(holdTimes).toEqual([soldAt.getTime(), soldAt.getTime()]);
    const releaseTime = ledgerTimes.find((row) => row.entry_type === "escrow_release")?.created_at.getTime();
    expect(releaseTime).toBe(soldAt.getTime() + 4 * 24 * 60 * 60 * 1000);

    const run = await runWalletReconciliation();
    expect(run.status).toBe("ok");
  });
});

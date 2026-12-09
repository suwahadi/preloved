import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { type DataBody, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

const browser = { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0" } };

describe("product view counting", () => {
  test("ignores bots, the owner, and views above 60 per minute per IP", async () => {
    const seller = await makeSeller(harness);
    const listing = await publishedListing(seller.client, await masterIds(harness));
    const path = `/api/v1/products/${listing.id}/views`;
    const visitor = new TestClient(harness, "10.20.30.40");

    const bot = await visitor.post<DataBody<{ counted: boolean }>>(path, undefined, {
      headers: { "user-agent": "Googlebot/2.1" },
    });
    expect(bot.body.data.counted).toBe(false);
    const owner = await seller.client.post<DataBody<{ counted: boolean }>>(path, undefined, browser);
    expect(owner.body.data.counted).toBe(false);

    for (let index = 0; index < 60; index += 1) {
      const counted = await visitor.post<DataBody<{ counted: boolean }>>(path, undefined, browser);
      expect(counted.body.data.counted).toBe(true);
    }
    const overLimit = await visitor.post<DataBody<{ counted: boolean }>>(path, undefined, browser);
    expect(overLimit.status).toBe(200);
    expect(overLimit.body.data.counted).toBe(false);

    const otherVisitor = new TestClient(harness, "10.20.30.41");
    const other = await otherVisitor.post<DataBody<{ counted: boolean }>>(path, undefined, browser);
    expect(other.body.data.counted).toBe(true);

    const [row] = await harness.sql<Array<{ view_count: number }>>`
      select view_count from products where id = ${listing.id}`;
    expect(Number(row?.view_count)).toBe(61);
  });
});

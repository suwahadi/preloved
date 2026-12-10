import { describe, expect, test } from "bun:test";
import { mergeNotifications, reconnectDelay } from "../lib/notifications";

const item = (id: string, createdAt: string, title = id) => ({ id, created_at: createdAt, title });

describe("mergeNotifications", () => {
  test("keeps the primary copy, drops duplicates, and sorts newest first", () => {
    const fresh = [item("c", "2026-12-10T10:02:00+07:00"), item("b", "2026-12-10T10:01:00+07:00", "fresh")];
    const loaded = [
      item("b", "2026-12-10T10:01:00+07:00", "stale"),
      item("a", "2026-12-10T10:00:00+07:00"),
      item("z", "2026-12-10T09:00:00+07:00"),
    ];
    const merged = mergeNotifications(fresh, loaded);
    expect(merged.map((entry) => entry.id)).toEqual(["c", "b", "a", "z"]);
    expect(merged[1]?.title).toBe("fresh");
  });

  test("breaks equal timestamps by id, newest id first", () => {
    const at = "2026-12-10T10:00:00+07:00";
    expect(mergeNotifications([item("a", at)], [item("b", at)]).map((entry) => entry.id)).toEqual(["b", "a"]);
  });
});

describe("reconnectDelay", () => {
  test("doubles from one second and stops at thirty seconds", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(reconnectDelay)).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000,
    ]);
  });
});

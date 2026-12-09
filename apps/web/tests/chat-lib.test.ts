import { describe, expect, test } from "bun:test";
import { isConversationEvent, mergeMessages } from "../lib/chat-messages";
import { safeNextPath } from "../lib/navigation";

const message = (id: string, createdAt: string, body = id) => ({ id, created_at: createdAt, body });

describe("mergeMessages", () => {
  test("dedupes by id, keeps the newest copy, and sorts ascending", () => {
    const existing = [message("b", "2026-12-09T10:01:00+07:00"), message("a", "2026-12-09T10:00:00+07:00")];
    const incoming = [
      message("b", "2026-12-09T10:01:00+07:00", "edited"),
      message("c", "2026-12-09T09:59:00+07:00"),
    ];
    const merged = mergeMessages(existing, incoming);
    expect(merged.map((item) => item.id)).toEqual(["c", "a", "b"]);
    expect(merged[2]?.body).toBe("edited");
  });

  test("breaks equal timestamps by id", () => {
    const at = "2026-12-09T10:00:00+07:00";
    expect(mergeMessages([message("z", at)], [message("m", at)]).map((item) => item.id)).toEqual(["m", "z"]);
  });

  test("compares instants across offsets", () => {
    const merged = mergeMessages(
      [message("wib", "2026-12-09T10:00:00+07:00")],
      [message("utc", "2026-12-09T02:30:00Z")],
    );
    expect(merged.map((item) => item.id)).toEqual(["utc", "wib"]);
  });
});

describe("isConversationEvent", () => {
  test("matches only payloads for the same conversation", () => {
    expect(isConversationEvent({ conversation_id: "c1" }, "c1")).toBe(true);
    expect(isConversationEvent({ conversation_id: "c2" }, "c1")).toBe(false);
    expect(isConversationEvent(null, "c1")).toBe(false);
    expect(isConversationEvent("c1", "c1")).toBe(false);
  });
});

describe("notification links", () => {
  test("allow only internal paths", () => {
    expect(safeNextPath("/inbox/abc", "")).toBe("/inbox/abc");
    expect(safeNextPath("https://evil.example", "")).toBe("");
    expect(safeNextPath("//evil.example", "")).toBe("");
  });
});

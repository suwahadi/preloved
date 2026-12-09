import { describe, expect, test } from "bun:test";
import { InProcessEventHub, type SseEvent } from "../../src/lib/events/hub";
import { checkOfferAmount, minimumOfferAmount } from "../../src/modules/chat/offer-rules";

describe("offer rules", () => {
  test("minimum uses the higher of percent and seller floor, rounded up", () => {
    expect(minimumOfferAmount(100_000, 50, null)).toBe(50_000);
    expect(minimumOfferAmount(99_999, 50, null)).toBe(50_000);
    expect(minimumOfferAmount(100_000, 50, 70_000)).toBe(70_000);
    expect(minimumOfferAmount(1, 50, null)).toBe(1);
  });

  test("amount must be at least the minimum and below the price", () => {
    expect(checkOfferAmount(49_999, 100_000, 50, null)).toBe("too_low");
    expect(checkOfferAmount(50_000, 100_000, 50, null)).toBe("ok");
    expect(checkOfferAmount(100_000, 100_000, 50, null)).toBe("too_high");
    expect(checkOfferAmount(65_000, 100_000, 50, 70_000)).toBe("too_low");
  });
});

describe("event hub", () => {
  test("delivers events only to the target user", () => {
    const hub = new InProcessEventHub();
    const received: SseEvent[] = [];
    const unsubscribe = hub.subscribe("a", (event) => received.push(event));
    hub.publish(["a", "b"], "message.created", { x: 1 });
    expect(received).toHaveLength(1);
    expect(hub.connectionCount("a")).toBe(1);
    unsubscribe();
    expect(hub.connectionCount()).toBe(0);
  });

  test("replays missed events and flags gaps", () => {
    const hub = new InProcessEventHub();
    hub.publish(["a"], "offer.updated", { n: 1 });
    hub.publish(["b"], "offer.updated", { n: 2 });
    hub.publish(["a"], "offer.updated", { n: 3 });
    const replay = hub.replay("a", "1");
    expect(replay.complete).toBe(true);
    expect(replay.events.map((event) => event.data.n)).toEqual([3]);
    expect(hub.replay("a", "999").complete).toBe(false);
    expect(hub.replay("a", "abc").complete).toBe(false);
    expect(hub.replay("a", undefined)).toEqual({ events: [], complete: true });
  });
});

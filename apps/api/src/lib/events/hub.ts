import type { SseEventType } from "@preloved/shared";

export type SseEvent = {
  id: string;
  type: SseEventType;
  userId: string;
  data: Record<string, unknown>;
};

export type EventListener = (event: SseEvent) => void;

export interface EventPublisher {
  publish(userIds: readonly string[], type: SseEventType, data: Record<string, unknown>): void;
}

const REPLAY_BUFFER_SIZE = 2000;

export class InProcessEventHub implements EventPublisher {
  readonly #listeners = new Map<string, Set<EventListener>>();
  readonly #buffer: SseEvent[] = [];
  #sequence = 0;

  publish(userIds: readonly string[], type: SseEventType, data: Record<string, unknown>): void {
    for (const userId of new Set(userIds)) {
      this.#sequence += 1;
      const event: SseEvent = { id: String(this.#sequence), type, userId, data };
      this.#buffer.push(event);
      if (this.#buffer.length > REPLAY_BUFFER_SIZE) this.#buffer.shift();
      for (const listener of this.#listeners.get(userId) ?? []) {
        try {
          listener(event);
        } catch {
          this.unsubscribe(userId, listener);
        }
      }
    }
  }

  subscribe(userId: string, listener: EventListener): () => void {
    const listeners = this.#listeners.get(userId) ?? new Set<EventListener>();
    listeners.add(listener);
    this.#listeners.set(userId, listeners);
    return () => this.unsubscribe(userId, listener);
  }

  unsubscribe(userId: string, listener: EventListener): void {
    const listeners = this.#listeners.get(userId);
    if (!listeners) return;
    listeners.delete(listener);
    if (listeners.size === 0) this.#listeners.delete(userId);
  }

  connectionCount(userId?: string): number {
    if (userId) return this.#listeners.get(userId)?.size ?? 0;
    let total = 0;
    for (const listeners of this.#listeners.values()) total += listeners.size;
    return total;
  }

  replay(userId: string, lastEventId: string | undefined): { events: SseEvent[]; complete: boolean } {
    if (!lastEventId || !/^\d{1,15}$/.test(lastEventId)) return { events: [], complete: !lastEventId };
    const last = Number(lastEventId);
    const oldest = this.#buffer[0] ? Number(this.#buffer[0].id) : this.#sequence + 1;
    const complete = last >= oldest - 1 && last <= this.#sequence;
    const events = this.#buffer.filter((event) => event.userId === userId && Number(event.id) > last);
    return { events, complete };
  }

  reset(): void {
    this.#listeners.clear();
    this.#buffer.length = 0;
    this.#sequence = 0;
  }
}

let activeHub = new InProcessEventHub();

export function eventHub(): InProcessEventHub {
  return activeHub;
}

export function setEventHub(hub: InProcessEventHub): void {
  activeHub = hub;
}

export function publishEvent(
  userIds: readonly string[],
  type: SseEventType,
  data: Record<string, unknown>,
): void {
  activeHub.publish(userIds, type, data);
}

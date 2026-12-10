"use client";

import { sseEventTypes } from "@preloved/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api/client";
import { publicEnv } from "@/lib/env";
import { reconnectDelay } from "@/lib/notifications";

type Handler = (data: unknown) => void;
type StreamEventType = (typeof sseEventTypes)[number] | "ready";

type UnreadCounts = { notifications: number; conversations: number };

type StreamContextValue = {
  subscribe: (type: StreamEventType, handler: Handler) => () => void;
  connected: boolean;
  counts: UnreadCounts;
  refreshCounts: () => void;
};

const StreamContext = createContext<StreamContextValue | null>(null);

const streamTypes: StreamEventType[] = [...sseEventTypes, "ready"];

async function fetchCounts(): Promise<UnreadCounts | null> {
  try {
    const [notifications, conversations] = await Promise.all([
      api.notifications["unread-count"].$get(),
      api.conversations["unread-count"].$get(),
    ]);
    if (!notifications.ok || !conversations.ok) return null;
    const [notificationBody, conversationBody] = await Promise.all([
      notifications.json(),
      conversations.json(),
    ]);
    return {
      notifications: notificationBody.data.unread,
      conversations: conversationBody.data.conversations,
    };
  } catch {
    return null;
  }
}

export function EventStreamProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const listeners = useRef(new Map<StreamEventType, Set<Handler>>());
  const [connected, setConnected] = useState(false);
  const [counts, setCounts] = useState<UnreadCounts>({ notifications: 0, conversations: 0 });
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshCounts = useCallback(() => {
    if (!enabled) return;
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      void fetchCounts().then((next) => {
        if (next) setCounts(next);
      });
    }, 300);
  }, [enabled]);

  const subscribe = useCallback((type: StreamEventType, handler: Handler) => {
    const set = listeners.current.get(type) ?? new Set<Handler>();
    set.add(handler);
    listeners.current.set(type, set);
    return () => {
      set.delete(handler);
    };
  }, []);

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    refreshCounts();
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    let stopped = false;
    const emit = (type: StreamEventType, raw: string) => {
      let data: unknown = null;
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }
      for (const handler of listeners.current.get(type) ?? []) handler(data);
      if (type !== "offer.updated") refreshCounts();
    };
    const connect = () => {
      if (stopped) return;
      retryTimer = null;
      const next = new EventSource(`${publicEnv.apiUrl}/api/v1/events/stream`, { withCredentials: true });
      source = next;
      for (const type of streamTypes) {
        next.addEventListener(type, (event) => emit(type, (event as MessageEvent<string>).data));
      }
      next.onopen = () => {
        if (failures > 0) refreshCounts();
        failures = 0;
        setConnected(true);
      };
      next.onerror = () => {
        setConnected(false);
        if (next.readyState !== EventSource.CLOSED) return;
        next.close();
        scheduleReconnect();
      };
    };
    const scheduleReconnect = () => {
      if (stopped || retryTimer) return;
      failures += 1;
      retryTimer = setTimeout(connect, reconnectDelay(failures));
    };
    const reconnectNow = () => {
      if (stopped || source?.readyState !== EventSource.CLOSED) return;
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      connect();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") reconnectNow();
    };
    connect();
    window.addEventListener("online", reconnectNow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      source?.close();
      window.removeEventListener("online", reconnectNow);
      document.removeEventListener("visibilitychange", onVisible);
      setConnected(false);
    };
  }, [enabled, refreshCounts]);

  useEffect(
    () => () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    },
    [],
  );

  const value = useMemo(
    () => ({ subscribe, connected, counts, refreshCounts }),
    [subscribe, connected, counts, refreshCounts],
  );
  return <StreamContext.Provider value={value}>{children}</StreamContext.Provider>;
}

const fallback: StreamContextValue = {
  subscribe: () => () => undefined,
  connected: false,
  counts: { notifications: 0, conversations: 0 },
  refreshCounts: () => undefined,
};

export function useEventStreamContext(): StreamContextValue {
  return useContext(StreamContext) ?? fallback;
}

export function useStreamEvent(type: StreamEventType, handler: Handler): void {
  const { subscribe } = useEventStreamContext();
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => subscribe(type, (data) => latest.current(data)), [subscribe, type]);
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useStreamEvent } from "./event-stream";

type RefreshEvent =
  | "message.created"
  | "conversation.updated"
  | "notification.created"
  | "offer.updated"
  | "order.updated";

export function LiveRefresh({ events }: { events: RefreshEvent[] }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedule = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => router.refresh(), 400);
  };
  useStreamEvent("message.created", () => events.includes("message.created") && schedule());
  useStreamEvent("conversation.updated", () => events.includes("conversation.updated") && schedule());
  useStreamEvent("notification.created", () => events.includes("notification.created") && schedule());
  useStreamEvent("offer.updated", () => events.includes("offer.updated") && schedule());
  useStreamEvent("order.updated", () => events.includes("order.updated") && schedule());
  useStreamEvent("ready", (data) => {
    if ((data as { resync?: boolean } | null)?.resync) schedule();
  });
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return null;
}

"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error";

type ToastItem = { id: number; tone: ToastTone; message: string };

export type ToastApi = {
  success: (message: string) => void;
  error: (message: string) => void;
  dismiss: (id: number) => void;
};

export const SUCCESS_TOAST_MS = 4000;
const MAX_TOASTS = 3;

const ToastContext = createContext<ToastApi | null>(null);

const noopToast: ToastApi = { success: () => undefined, error: () => undefined, dismiss: () => undefined };

export function useToast(): ToastApi {
  return useContext(ToastContext) ?? noopToast;
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const Icon = item.tone === "success" ? CircleCheck : CircleAlert;
  return (
    <div
      role={item.tone === "error" ? "alert" : "status"}
      className={cn(
        "pointer-events-auto flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg animate-toast-in motion-reduce:animate-none",
        item.tone === "success"
          ? "border-dot-success/30 bg-success text-success-foreground"
          : "border-dot-danger/30 bg-danger-soft text-danger-soft-foreground",
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <p className="min-w-0 flex-1 break-words font-medium">{item.message}</p>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label={copy.common.closeNotice}
        className="-m-1 rounded-md p-1 opacity-70 hover:opacity-100"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      counter.current += 1;
      const id = counter.current;
      setItems((current) =>
        [...current.filter((item) => item.message !== message), { id, tone, message }].slice(-MAX_TOASTS),
      );
      if (tone === "success") {
        timers.current.set(
          id,
          window.setTimeout(() => dismiss(id), SUCCESS_TOAST_MS),
        );
      }
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push("success", message),
      error: (message) => push("error", message),
      dismiss,
    }),
    [push, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section
        aria-label={copy.common.toastRegion}
        className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96 sm:items-stretch sm:px-0 print:hidden"
      >
        {items.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}

"use client";

import { CircleHelp, TriangleAlert } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export type ConfirmTone = "danger" | "primary";

export type ConfirmOptions = {
  title: string;
  description?: string;
  details?: ReadonlyArray<{ label: string; value: string }>;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  typeToConfirm?: string;
};

type ConfirmRequest = ConfirmOptions & { resolve: (value: boolean) => void };

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

function nativeConfirm(options: ConfirmOptions): Promise<boolean> {
  return Promise.resolve(window.confirm([options.title, options.description].filter(Boolean).join("\n\n")));
}

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext) ?? nativeConfirm;
}

function ConfirmDialogView({
  request,
  onClose,
}: {
  request: ConfirmRequest;
  onClose: (value: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const titleId = useId();
  const descriptionId = useId();
  const inputId = useId();
  const tone = request.tone ?? "danger";
  const locked = Boolean(request.typeToConfirm) && typed.trim() !== request.typeToConfirm;
  const Icon = tone === "danger" ? TriangleAlert : CircleHelp;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const closeOnBackdrop = (event: MouseEvent) => {
      if (event.target === dialog) onClose(false);
    };
    dialog.addEventListener("click", closeOnBackdrop);
    if (!dialog.open) dialog.showModal();
    if (request.typeToConfirm) inputRef.current?.focus();
    else if (tone === "danger") cancelRef.current?.focus();
    else confirmRef.current?.focus();
    return () => {
      dialog.removeEventListener("click", closeOnBackdrop);
      root.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [request.typeToConfirm, tone, onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={request.description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose(false);
      }}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40 open:animate-sheet-in motion-reduce:open:animate-none sm:m-auto sm:max-w-md sm:rounded-xl sm:open:animate-dialog-in"
    >
      <form
        method="dialog"
        className="flex flex-col gap-4 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!locked) onClose(true);
        }}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-full",
              tone === "danger" ? "bg-danger-soft text-destructive" : "bg-success text-primary",
            )}
          >
            <Icon className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1 pt-1">
            <h2 id={titleId} className="text-base font-semibold">
              {request.title}
            </h2>
            {request.description ? (
              <p id={descriptionId} className="text-sm text-muted-foreground">
                {request.description}
              </p>
            ) : null}
          </div>
        </div>
        {request.details && request.details.length > 0 ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-muted px-4 py-3 text-sm">
            {request.details.map((item) => (
              <div key={item.label} className="contents">
                <dt className="text-muted-foreground">{item.label}</dt>
                <dd className="min-w-0 break-words font-medium">{item.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {request.typeToConfirm ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={inputId} className="text-sm font-medium">
              {copy.common.typeToConfirm(request.typeToConfirm)}
            </label>
            <Input
              ref={inputRef}
              id={inputId}
              value={typed}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2" data-dialog-actions="">
          <Button
            ref={cancelRef}
            variant="outline"
            className="h-auto min-h-10 whitespace-normal text-center"
            onClick={() => onClose(false)}
          >
            {request.cancelLabel ?? copy.common.cancel}
          </Button>
          <Button
            ref={confirmRef}
            type="submit"
            variant={tone === "danger" ? "destructive" : "default"}
            className="h-auto min-h-10 whitespace-normal text-center"
            disabled={locked}
          >
            {request.confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const pending = useRef<ConfirmRequest | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    pending.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const next = { ...options, resolve };
      pending.current = next;
      setRequest(next);
    });
  }, []);

  const close = useCallback((value: boolean) => {
    pending.current?.resolve(value);
    pending.current = null;
    setRequest(null);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {request ? <ConfirmDialogView key={request.title} request={request} onClose={close} /> : null}
    </ConfirmContext.Provider>
  );
}

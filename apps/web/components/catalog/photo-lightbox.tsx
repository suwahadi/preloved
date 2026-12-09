"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ProductDetail } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";

type Image = ProductDetail["images"][number];

const controlClass =
  "flex size-11 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-30";

export function PhotoLightbox({
  images,
  title,
  index,
  onIndexChange,
  onClose,
}: {
  images: Image[];
  title: string;
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = useRef<(delta: number) => void>(() => {});
  const open = index !== null;
  const last = images.length - 1;

  step.current = (delta: number) => {
    if (index === null) return;
    const target = index + delta;
    if (target >= 0 && target <= last) onIndexChange(target);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      step.current(event.key === "ArrowLeft" ? -1 : 1);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (dialog.open) dialog.close();
      root.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    const focused = document.activeElement;
    if (index === 0 && focused === previousRef.current) nextRef.current?.focus();
    else if (index === last && focused === nextRef.current) previousRef.current?.focus();
    else if (index !== null && (focused === document.body || focused === null)) closeRef.current?.focus();
  }, [index, last]);

  if (index === null) return null;
  const image = images[index];
  if (!image) return null;
  const hasMany = images.length > 1;

  return (
    <dialog
      ref={dialogRef}
      aria-label={copy.product.lightbox}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        const target = event.target as Element;
        if (target instanceof HTMLImageElement || target.closest("button")) return;
        onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black"
    >
      <div className="relative flex size-full items-center justify-center">
        <img
          key={image.id}
          src={image.large}
          alt={image.alt_text ?? `${title} (${index + 1})`}
          width={image.width}
          height={image.height}
          className="max-h-dvh max-w-full animate-content-in object-contain"
        />
        <p className="sr-only" aria-live="polite">
          {copy.product.photoOf(index + 1, images.length)}
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={copy.product.closePhoto}
          className={`${controlClass} absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))]`}
        >
          <X aria-hidden="true" className="size-6" />
        </button>
        {hasMany ? (
          <>
            <button
              ref={previousRef}
              type="button"
              onClick={() => step.current(-1)}
              disabled={index === 0}
              aria-label={copy.product.previousPhoto}
              className={`${controlClass} absolute left-3 top-1/2 -translate-y-1/2`}
            >
              <ChevronLeft aria-hidden="true" className="size-6" />
            </button>
            <button
              ref={nextRef}
              type="button"
              onClick={() => step.current(1)}
              disabled={index === last}
              aria-label={copy.product.nextPhoto}
              className={`${controlClass} absolute right-3 top-1/2 -translate-y-1/2`}
            >
              <ChevronRight aria-hidden="true" className="size-6" />
            </button>
          </>
        ) : null}
      </div>
    </dialog>
  );
}

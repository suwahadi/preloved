"use client";

import { useEffect, useRef, useState } from "react";
import type { ProductDetail } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { PhotoLightbox } from "./photo-lightbox";

type Image = ProductDetail["images"][number];

export function slideIndex(scrollLeft: number, slideWidth: number, count: number): number {
  if (slideWidth <= 0 || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / slideWidth)));
}

export function ProductGallery({ images, title }: { images: Image[]; title: string }) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const track = useRef<HTMLUListElement>(null);
  const target = useRef<number | null>(null);
  const returnFocus = useRef<number | null>(null);

  function scrollToSlide(index: number, behavior: ScrollBehavior) {
    const element = track.current;
    if (!element) return;
    target.current = index;
    element.scrollTo({ left: index * element.clientWidth, behavior });
  }

  function show(index: number) {
    setActive(index);
    scrollToSlide(index, "smooth");
  }

  function onScroll() {
    const element = track.current;
    if (!element || element.clientWidth === 0) return;
    const index = slideIndex(element.scrollLeft, element.clientWidth, images.length);
    if (target.current !== null) {
      if (index === target.current && Math.abs(element.scrollLeft - index * element.clientWidth) < 2) {
        target.current = null;
      }
      return;
    }
    if (index !== active) setActive(index);
  }

  useEffect(() => {
    if (lightbox !== null || returnFocus.current === null) return;
    const index = returnFocus.current;
    returnFocus.current = null;
    track.current
      ?.querySelectorAll<HTMLButtonElement>("button[data-slide]")
      [index]?.focus({ preventScroll: true });
  }, [lightbox]);

  function closeLightbox() {
    if (lightbox === null) return;
    if (lightbox !== active) {
      setActive(lightbox);
      scrollToSlide(lightbox, "instant");
    }
    returnFocus.current = lightbox;
    setLightbox(null);
  }

  if (images.length === 0) {
    return (
      <div className="flex aspect-[4/5] items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">
        {copy.catalog.noPhoto}
      </div>
    );
  }

  return (
    <section aria-label={copy.product.gallery} className="flex flex-col gap-3">
      <ul
        ref={track}
        onScroll={onScroll}
        onPointerDown={() => {
          target.current = null;
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-lg bg-muted [scrollbar-width:none]"
      >
        {images.map((image, index) => (
          <li key={image.id} className="w-full shrink-0 snap-center">
            <button
              type="button"
              data-slide
              onClick={() => setLightbox(index)}
              aria-haspopup="dialog"
              aria-label={`${copy.product.openPhoto}: ${copy.product.photoOf(index + 1, images.length)}`}
              className="relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden"
            >
              <img
                src={image.thumb}
                alt=""
                aria-hidden="true"
                loading={index === 0 ? "eager" : "lazy"}
                className="absolute inset-0 size-full scale-110 object-cover opacity-70 blur-2xl"
              />
              <img
                src={image.medium}
                srcSet={`${image.medium} 800w, ${image.large} 1600w`}
                sizes="(min-width: 1024px) 560px, 100vw"
                alt={image.alt_text ?? `${title} (${index + 1})`}
                width={image.width}
                height={image.height}
                loading={index === 0 ? "eager" : "lazy"}
                className="relative size-full object-contain"
              />
            </button>
          </li>
        ))}
      </ul>
      {images.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto">
          {images.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => show(index)}
                aria-label={copy.product.photoOf(index + 1, images.length)}
                aria-current={index === active ? "true" : undefined}
                className={cn(
                  "block size-16 overflow-hidden rounded-md border-2",
                  index === active ? "border-primary" : "border-transparent",
                )}
              >
                <img src={image.thumb} alt="" width={64} height={64} className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <PhotoLightbox
        images={images}
        title={title}
        index={lightbox}
        onIndexChange={setLightbox}
        onClose={closeLightbox}
      />
    </section>
  );
}

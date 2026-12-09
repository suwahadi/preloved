"use client";

import { useRef, useState } from "react";
import type { ProductDetail } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

type Image = ProductDetail["images"][number];

export function ProductGallery({ images, title }: { images: Image[]; title: string }) {
  const [active, setActive] = useState(0);
  const track = useRef<HTMLUListElement>(null);

  function show(index: number) {
    setActive(index);
    const slide = track.current?.children[index];
    if (slide instanceof HTMLElement) {
      track.current?.scrollTo({ left: slide.offsetLeft, behavior: "smooth" });
    }
  }

  function onScroll() {
    const element = track.current;
    if (!element || element.clientWidth === 0) return;
    const index = Math.round(element.scrollLeft / element.clientWidth);
    if (index !== active) setActive(index);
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
        className="flex snap-x snap-mandatory overflow-x-auto rounded-lg bg-muted [scrollbar-width:none]"
      >
        {images.map((image, index) => (
          <li key={image.id} className="w-full shrink-0 snap-center">
            <a
              href={image.large}
              target="_blank"
              rel="noopener"
              aria-label={`${copy.product.openPhoto}: ${copy.product.photoOf(index + 1, images.length)}`}
              className="block aspect-[4/5] cursor-zoom-in"
            >
              <img
                src={image.medium}
                srcSet={`${image.medium} 800w, ${image.large} 1600w`}
                sizes="(min-width: 1024px) 560px, 100vw"
                alt={image.alt_text ?? `${title} (${index + 1})`}
                width={image.width}
                height={image.height}
                loading={index === 0 ? "eager" : "lazy"}
                className="size-full object-contain"
              />
            </a>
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
    </section>
  );
}

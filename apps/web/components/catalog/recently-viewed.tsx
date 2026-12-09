"use client";

import { formatRupiah } from "@preloved/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { copy } from "@/lib/copy";
import { type RecentProduct, readRecentlyViewed } from "@/lib/recently-viewed";

export function RecentlyViewed({ excludeId, limit = 8 }: { excludeId?: string; limit?: number }) {
  const [items, setItems] = useState<RecentProduct[]>([]);
  useEffect(() => {
    setItems(
      readRecentlyViewed()
        .filter((item) => item.id !== excludeId)
        .slice(0, limit),
    );
  }, [excludeId, limit]);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="recently-viewed-title" className="py-6">
      <h2 id="recently-viewed-title" className="text-lg font-semibold">
        {copy.catalog.recentTitle}
      </h2>
      <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-2">
        {items.map((item) => (
          <li key={item.id} className="w-32 shrink-0 snap-start">
            <Link href={`/products/${item.slug}`} className="flex flex-col gap-1 text-xs">
              <span className="block aspect-[4/5] overflow-hidden rounded-md bg-muted">
                {item.thumb ? (
                  <img
                    src={item.thumb}
                    alt={item.title}
                    width={item.width ?? undefined}
                    height={item.height ?? undefined}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : null}
              </span>
              <span className="font-semibold">{formatRupiah(item.price)}</span>
              <span className="line-clamp-1 text-muted-foreground">{item.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api/client";
import { type RecentProduct, rememberProduct } from "@/lib/recently-viewed";

export function ProductViewBeacon({ product, isOwner }: { product: RecentProduct; isOwner: boolean }) {
  useEffect(() => {
    rememberProduct(product);
    if (isOwner) return;
    track("product_view");
    const key = `preloved:viewed:${product.id}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    api.products[":id"].views.$post({ param: { id: product.id } }).catch(() => undefined);
  }, [product, isOwner]);
  return null;
}

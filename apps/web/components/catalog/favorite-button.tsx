"use client";

import { Heart } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { loginHref, returnPathFor, withIntent } from "@/lib/navigation";
import { cn } from "@/lib/utils";

type FavoriteButtonProps = {
  productId: string;
  initialFavorited: boolean;
  initialCount: number;
  signedIn: boolean;
  className?: string;
  showCount?: boolean;
};

export function FavoriteButton({
  productId,
  initialFavorited,
  initialCount,
  signedIn,
  className,
  showCount = true,
}: FavoriteButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [favorited, setFavorited] = useState(initialFavorited);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);
  const [server, setServer] = useState({ favorited: initialFavorited, count: initialCount });
  if (server.favorited !== initialFavorited || server.count !== initialCount) {
    setServer({ favorited: initialFavorited, count: initialCount });
    setFavorited(initialFavorited);
    setCount(initialCount);
  }

  async function toggle() {
    if (!signedIn) {
      router.push(
        loginHref(withIntent(returnPathFor(pathname, window.location.search), "favorite", productId)),
      );
      return;
    }
    if (pending) return;
    const next = !favorited;
    setPending(true);
    setFavorited(next);
    setCount((value) => Math.max(0, value + (next ? 1 : -1)));
    try {
      const request = api.users.me.favorites[":productId"];
      const body = await unwrap(
        next ? request.$put({ param: { productId } }) : request.$delete({ param: { productId } }),
      );
      setFavorited(body.data.favorited);
      setCount(body.data.favorite_count);
      if (next) track("favorite_add");
    } catch {
      setFavorited(!next);
      setCount((value) => Math.max(0, value + (next ? -1 : 1)));
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={favorited}
      aria-label={favorited ? copy.catalog.favoriteRemove : copy.catalog.favoriteAdd}
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-1 text-xs font-medium shadow-sm hover:bg-background",
        className,
      )}
    >
      <Heart
        aria-hidden="true"
        className={cn("size-4", favorited ? "fill-destructive text-destructive" : "text-foreground")}
      />
      {showCount ? <span>{count}</span> : null}
    </button>
  );
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { type PendingIntent, readIntent, withoutIntent } from "@/lib/navigation";

async function runIntent(pending: PendingIntent): Promise<{ message?: string; redirect?: string }> {
  switch (pending.intent) {
    case "favorite": {
      await unwrap(api.users.me.favorites[":productId"].$put({ param: { productId: pending.target } }));
      track("favorite_add");
      return { message: copy.intent.favorited };
    }
    case "follow": {
      await unwrap(api.sellers[":username"].follow.$put({ param: { username: pending.target } }));
      return { message: copy.intent.followed };
    }
    case "chat":
    case "offer": {
      const result = await unwrap(api.conversations.$post({ json: { product_id: pending.target } }));
      return {
        redirect: `/inbox/${result.data.id}${pending.intent === "offer" ? "?offer=1" : ""}`,
      };
    }
  }
}

export function IntentRunner({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!signedIn || !pathname) return;
    const params = new URLSearchParams(searchParams.toString());
    const pending = readIntent(params);
    if (!pending) return;
    const key = `${pathname}?${params.toString()}`;
    if (handled.current === key) return;
    handled.current = key;
    router.replace(withoutIntent(pathname, params), { scroll: false });
    void runIntent(pending)
      .then((outcome) => {
        if (outcome.message) toast.success(outcome.message);
        if (outcome.redirect) router.push(outcome.redirect);
        else router.refresh();
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : copy.common.unexpectedError);
      });
  }, [signedIn, pathname, searchParams, router, toast]);

  return null;
}

"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { loginHref, returnPathFor, withIntent } from "@/lib/navigation";

export function FollowButton({
  username,
  initialFollowing,
  initialCount,
  signedIn,
}: {
  username: string;
  initialFollowing: boolean;
  initialCount: number;
  signedIn: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);
  const [server, setServer] = useState({ following: initialFollowing, count: initialCount });
  if (server.following !== initialFollowing || server.count !== initialCount) {
    setServer({ following: initialFollowing, count: initialCount });
    setFollowing(initialFollowing);
    setCount(initialCount);
  }

  async function toggle() {
    if (!signedIn) {
      router.push(loginHref(withIntent(returnPathFor(pathname, window.location.search), "follow", username)));
      return;
    }
    setPending(true);
    try {
      const request = api.sellers[":username"].follow;
      const body = await unwrap(
        following ? request.$delete({ param: { username } }) : request.$put({ param: { username } }),
      );
      setFollowing(body.data.following);
      setCount(body.data.follower_count);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : copy.common.unexpectedError);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        variant={following ? "outline" : "default"}
        size="sm"
        onClick={toggle}
        disabled={pending}
        aria-pressed={following}
      >
        {following ? copy.seller.unfollow : copy.seller.follow}
      </Button>
      <span className="text-sm text-muted-foreground">{copy.product.followers(count)}</span>
    </div>
  );
}

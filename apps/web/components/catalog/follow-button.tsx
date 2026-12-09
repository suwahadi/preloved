"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";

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
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const request = api.sellers[":username"].follow;
      const body = await unwrap(
        following ? request.$delete({ param: { username } }) : request.$put({ param: { username } }),
      );
      setFollowing(body.data.following);
      setCount(body.data.follower_count);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : copy.common.unexpectedError);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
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
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

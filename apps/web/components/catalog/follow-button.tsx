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
  signedIn,
}: {
  username: string;
  initialFollowing: boolean;
  signedIn: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [following, setFollowing] = useState(initialFollowing);
  const [pending, setPending] = useState(false);
  const [server, setServer] = useState(initialFollowing);
  if (server !== initialFollowing) {
    setServer(initialFollowing);
    setFollowing(initialFollowing);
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
      router.refresh();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : copy.common.unexpectedError);
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant={following ? "outline" : "default"}
      size="sm"
      className="flex-1 sm:flex-none"
      onClick={toggle}
      disabled={pending}
      aria-pressed={following}
    >
      {following ? copy.seller.unfollow : copy.seller.follow}
    </Button>
  );
}

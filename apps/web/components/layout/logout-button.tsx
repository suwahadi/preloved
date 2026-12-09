"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function LogoutButton() {
  const router = useRouter();
  const logout = useAction(async () => unwrap(api.auth.logout.$post()));

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={logout.pending}
      onClick={async () => {
        await logout.run();
        router.push("/");
        router.refresh();
      }}
    >
      {copy.common.logout}
    </Button>
  );
}

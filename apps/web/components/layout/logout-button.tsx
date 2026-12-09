"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const logout = useAction(async () => unwrap(api.auth.logout.$post()));

  return (
    <button
      type="button"
      className={className}
      disabled={logout.pending}
      onClick={async () => {
        await logout.run();
        router.push("/");
        router.refresh();
      }}
    >
      <LogOut aria-hidden="true" className="size-4" />
      {copy.common.logout}
    </button>
  );
}

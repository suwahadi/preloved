"use client";

import { useRouter } from "next/navigation";
import { copy } from "@/lib/copy";

export function WelcomeLater({ className }: { className?: string }) {
  const router = useRouter();

  function leave() {
    const sameOrigin = document.referrer.startsWith(window.location.origin);
    if (sameOrigin && window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <button type="button" onClick={leave} className={className}>
      {copy.welcome.later}
    </button>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";

export function FlashToast({ message, param }: { message: string; param: string }) {
  const toast = useToast();
  const router = useRouter();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast.success(message);
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
  }, [message, param, router, toast]);

  return null;
}

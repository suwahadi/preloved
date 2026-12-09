"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { returnPathFor } from "@/lib/navigation";

export function useReturnPath(): string {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return returnPathFor(pathname, searchParams.toString());
}

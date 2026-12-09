"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";

export function SearchTracker({ query }: { query: string }) {
  useEffect(() => {
    track("search", { length: query.length });
  }, [query]);
  return null;
}

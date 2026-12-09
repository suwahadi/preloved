import { useState } from "react";
import { type AccumulatedPages, accumulatePages } from "../listing-window";

export function useAccumulatedPages<T extends { id: string }>({
  items,
  key,
  firstPage,
  page,
}: {
  items: T[];
  key: string;
  firstPage: number;
  page: number;
}): AccumulatedPages<T> {
  const [state, setState] = useState(() => ({
    source: items,
    pages: { key, firstPage, lastPage: page, items },
  }));
  if (state.source === items) return state.pages;
  const next = {
    source: items,
    pages: accumulatePages(state.pages, { key, firstPage, lastPage: page, items }),
  };
  setState(next);
  return next.pages;
}

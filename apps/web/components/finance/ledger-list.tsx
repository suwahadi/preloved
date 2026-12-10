"use client";

import {
  formatRupiah,
  formatShortDateTimeWib,
  ledgerEntryTypeLabels,
  walletBucketLabels,
  walletBuckets,
} from "@preloved/shared";
import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyNote } from "@/components/ui/empty-note";
import { filterPillClass, filterRowClass } from "@/components/ui/filter-pills";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { LedgerEntry, LedgerPage } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function LedgerList({ initial, bucket }: { initial: LedgerPage; bucket: string | null }) {
  const [entries, setEntries] = useState<LedgerEntry[]>(initial.data);
  const [cursor, setCursor] = useState<string | null>(initial.meta.next_cursor);
  const more = useAction(async (next: string) => {
    const query: Record<string, string> = { cursor: next };
    if (bucket) query.bucket = bucket;
    return unwrap(api.wallet.ledger.$get({ query }));
  });

  async function loadMore() {
    if (!cursor) return;
    const result = await more.run(cursor);
    if (!result) return;
    setEntries((current) => [...current, ...result.data]);
    setCursor(result.meta.next_cursor);
  }

  const filters: Array<{ value: string | null; label: string }> = [
    { value: null, label: copy.wallet.allBuckets },
    ...walletBuckets.map((value) => ({ value, label: walletBucketLabels[value] })),
  ];

  return (
    <section aria-labelledby="ledger-title" className="flex flex-col gap-3">
      <h2 id="ledger-title" className="text-lg font-semibold">
        {copy.wallet.history}
      </h2>
      <nav aria-label={copy.wallet.history} className={filterRowClass}>
        {filters.map((filter) => (
          <Link
            key={filter.label}
            href={filter.value ? `/account/wallet?bucket=${filter.value}` : "/account/wallet"}
            aria-current={filter.value === bucket ? "page" : undefined}
            className={filterPillClass(filter.value === bucket)}
          >
            {filter.label}
          </Link>
        ))}
      </nav>
      {entries.length === 0 ? (
        <EmptyNote>{copy.wallet.emptyHistory}</EmptyNote>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-start justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{ledgerEntryTypeLabels[entry.entry_type]}</p>
                <p className="text-muted-foreground">{entry.description}</p>
                <p className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
                  <span>{walletBucketLabels[entry.bucket]}</span>
                  <time dateTime={entry.created_at} className="whitespace-nowrap">
                    {formatShortDateTimeWib(entry.created_at)}
                  </time>
                  {entry.order_number && !entry.description.includes(entry.order_number) ? (
                    <span className="whitespace-nowrap font-mono">{entry.order_number}</span>
                  ) : null}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p
                  className={
                    entry.direction === "credit" ? "font-semibold text-success-foreground" : "font-semibold"
                  }
                >
                  {entry.direction === "credit" ? "+" : "−"} {formatRupiah(entry.amount)}
                </p>
                <p className="text-xs text-muted-foreground">{formatRupiah(entry.balance_after)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {more.error ? <Alert variant="error">{more.error}</Alert> : null}
      {cursor ? (
        <Button variant="outline" className="self-start" disabled={more.pending} onClick={loadMore}>
          {copy.wallet.loadMore}
        </Button>
      ) : null}
    </section>
  );
}

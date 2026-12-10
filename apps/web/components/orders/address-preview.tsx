"use client";

import { useState } from "react";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";

type AddressSnapshot = NonNullable<OrderDetail["shipping_address"]>;

export function AddressPreview({ address }: { address: AddressSnapshot }) {
  const [expanded, setExpanded] = useState(false);
  const full = `${address.full_address}, ${address.district}, ${address.city_name}, ${address.province_name} ${address.postal_code}`;
  return (
    <div className="flex min-w-0 flex-col items-end gap-0.5 text-right">
      {expanded ? (
        <p className="text-sm">
          {address.recipient_name} · {address.phone}
          <br />
          {full}
        </p>
      ) : (
        <p className="w-full truncate text-sm">
          {address.recipient_name}, {full}
        </p>
      )}
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="text-xs font-medium text-primary hover:underline"
      >
        {expanded ? copy.orders.seeLess : copy.orders.seeAll}
      </button>
    </div>
  );
}

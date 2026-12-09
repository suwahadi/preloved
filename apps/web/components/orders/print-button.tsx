"use client";

import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";

export function PrintButton() {
  return (
    <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
      {copy.orders.print}
    </Button>
  );
}

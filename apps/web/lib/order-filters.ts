import { type OrderStatus, orderStatuses } from "@preloved/shared";
import { firstParam } from "./search-params";

export function parseOrderFilters(params: Record<string, string | string[] | undefined>): {
  status: OrderStatus | null;
  page: number;
} {
  const raw = firstParam(params.status);
  const status = orderStatuses.find((value) => value === raw) ?? null;
  const page = Math.max(1, Math.floor(Number(firstParam(params.page) ?? "1")) || 1);
  return { status, page };
}

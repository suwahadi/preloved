import { type OrderStatusGroup, orderStatusGroups } from "@preloved/shared";
import { firstParam } from "./search-params";

export function parseOrderFilters(params: Record<string, string | string[] | undefined>): {
  group: OrderStatusGroup | null;
  page: number;
} {
  const raw = firstParam(params.group);
  const group = orderStatusGroups.find((value) => value === raw) ?? null;
  const page = Math.max(1, Math.floor(Number(firstParam(params.page) ?? "1")) || 1);
  return { group, page };
}

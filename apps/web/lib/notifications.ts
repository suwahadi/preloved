type NotificationLike = { id: string; created_at: string };

export function mergeNotifications<T extends NotificationLike>(primary: T[], secondary: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of secondary) byId.set(item.id, item);
  for (const item of primary) byId.set(item.id, item);
  return [...byId.values()].sort((left, right) => {
    const time = Date.parse(right.created_at) - Date.parse(left.created_at);
    return time !== 0 ? time : right.id.localeCompare(left.id);
  });
}

export function reconnectDelay(failures: number): number {
  return Math.min(30_000, 1_000 * 2 ** Math.max(0, failures - 1));
}

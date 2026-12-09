type Sortable = { id: string; created_at: string };

export function mergeMessages<T extends Sortable>(existing: readonly T[], incoming: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => {
    const time = Date.parse(a.created_at) - Date.parse(b.created_at);
    if (time !== 0) return time;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function isConversationEvent(data: unknown, conversationId: string): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { conversation_id?: unknown }).conversation_id === conversationId
  );
}

export const MAX_CHAT_IMAGES = 5;

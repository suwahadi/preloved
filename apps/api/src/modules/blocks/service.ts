import { toWibIso } from "@preloved/shared";
import { AppError, notFound } from "../../lib/errors";
import { avatarUrl } from "../../lib/media/urls";
import * as repository from "./repository";
import type { BlockedUser, BlockState } from "./schemas";

export async function assertNotBlocked(userA: string, userB: string): Promise<void> {
  if (await repository.isBlockedBetween(userA, userB)) throw new AppError("USER_BLOCKED", 403);
}

export async function listBlocked(userId: string): Promise<BlockedUser[]> {
  const rows = await repository.listBlocked(userId);
  return rows.map((row) => {
    const deleted = row.status === "deleted";
    return {
      id: row.id,
      name: deleted ? "Pengguna dihapus" : row.name,
      username: deleted ? null : row.username,
      avatar_url: deleted ? null : avatarUrl(row.id, row.avatar_media_id),
      blocked_at: toWibIso(row.blocked_at),
    };
  });
}

export async function blockUser(userId: string, targetId: string): Promise<BlockState> {
  if (userId === targetId) throw new AppError("CANNOT_BLOCK_SELF", 422);
  if (!(await repository.findBlockableUser(targetId))) throw notFound();
  await repository.insertBlock(userId, targetId);
  return { user_id: targetId, blocked: true };
}

export async function unblockUser(userId: string, targetId: string): Promise<BlockState> {
  await repository.deleteBlock(userId, targetId);
  return { user_id: targetId, blocked: false };
}

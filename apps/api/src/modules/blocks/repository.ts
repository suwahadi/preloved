import { sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";

export type BlockedUserRow = {
  id: string;
  name: string;
  username: string | null;
  avatar_media_id: string | null;
  status: string;
  blocked_at: string;
};

export async function isBlockedBetween(
  userA: string,
  userB: string,
  executor: DbExecutor = db,
): Promise<boolean> {
  const rows = await executor.execute(sql`
    select 1 from user_blocks
    where (blocker_id = ${userA} and blocked_id = ${userB})
       or (blocker_id = ${userB} and blocked_id = ${userA})
    limit 1
  `);
  return rows.length > 0;
}

export async function blockDirection(
  viewerId: string,
  otherId: string,
): Promise<{ blocked_by_me: boolean; blocked_me: boolean }> {
  const rows = (await db.execute(sql`
    select
      exists (select 1 from user_blocks where blocker_id = ${viewerId} and blocked_id = ${otherId}) as blocked_by_me,
      exists (select 1 from user_blocks where blocker_id = ${otherId} and blocked_id = ${viewerId}) as blocked_me
  `)) as unknown as Array<{ blocked_by_me: boolean; blocked_me: boolean }>;
  return rows[0] ?? { blocked_by_me: false, blocked_me: false };
}

export async function findBlockableUser(userId: string): Promise<{ id: string } | undefined> {
  const rows = (await db.execute(sql`
    select id from users where id = ${userId} and status <> 'deleted'
  `)) as unknown as Array<{ id: string }>;
  return rows[0];
}

export async function insertBlock(blockerId: string, blockedId: string): Promise<void> {
  await db.execute(sql`
    insert into user_blocks (blocker_id, blocked_id) values (${blockerId}, ${blockedId})
    on conflict do nothing
  `);
}

export async function deleteBlock(blockerId: string, blockedId: string): Promise<void> {
  await db.execute(sql`
    delete from user_blocks where blocker_id = ${blockerId} and blocked_id = ${blockedId}
  `);
}

export async function listBlocked(blockerId: string): Promise<BlockedUserRow[]> {
  return (await db.execute(sql`
    select u.id, u.name, u.username, u.avatar_media_id, u.status,
           to_char(b.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as blocked_at
    from user_blocks b
    join users u on u.id = b.blocked_id
    where b.blocker_id = ${blockerId}
    order by b.created_at desc
    limit 500
  `)) as unknown as BlockedUserRow[];
}

import { z } from "@hono/zod-openapi";

export const UserIdParamSchema = z.object({ userId: z.uuid() });

export const BlockedUserSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    username: z.string().nullable(),
    avatar_url: z.string().nullable(),
    blocked_at: z.string(),
  })
  .openapi("BlockedUser");

export const BlockStateSchema = z.object({ user_id: z.uuid(), blocked: z.boolean() }).openapi("BlockState");

export type BlockedUser = z.infer<typeof BlockedUserSchema>;
export type BlockState = z.infer<typeof BlockStateSchema>;

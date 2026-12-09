import { z } from "@hono/zod-openapi";

export const ProductIdParamSchema = z.object({ productId: z.uuid() });

export const FavoriteStateSchema = z
  .object({ product_id: z.uuid(), favorited: z.boolean(), favorite_count: z.number().int() })
  .openapi("FavoriteState");

export const FollowedSellerSchema = z
  .object({
    id: z.uuid(),
    username: z.string().nullable(),
    name: z.string(),
    avatar_url: z.string().nullable(),
    active_listing_count: z.number().int(),
    followed_at: z.string(),
  })
  .openapi("FollowedSeller");

export type FavoriteState = z.infer<typeof FavoriteStateSchema>;
export type FollowedSeller = z.infer<typeof FollowedSellerSchema>;

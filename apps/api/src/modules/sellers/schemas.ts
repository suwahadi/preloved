import { z } from "@hono/zod-openapi";
import { searchSorts } from "@preloved/shared";

export const UsernameParamSchema = z.object({ username: z.string().min(3).max(30) });

export const SellerProfileSchema = z
  .object({
    id: z.uuid(),
    username: z.string(),
    name: z.string(),
    bio: z.string().nullable(),
    avatar_url: z.string().nullable(),
    on_vacation: z.boolean(),
    vacation_ends_at: z.string().nullable(),
    follower_count: z.number().int(),
    active_listing_count: z.number().int(),
    sold_count: z.number().int(),
    rating_average: z.number().nullable(),
    rating_count: z.number().int(),
    cancellations_90d: z.number().int(),
    city: z.string().nullable(),
    joined_at: z.string(),
    is_following: z.boolean(),
    is_self: z.boolean(),
  })
  .openapi("SellerProfile");

export const SellerProductsQuerySchema = z.object({
  sort: z.enum(searchSorts).optional(),
  page: z.coerce.number().int().min(1).max(50).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const SellerReviewSchema = z
  .object({
    id: z.uuid(),
    rating: z.number().int(),
    comment: z.string().nullable(),
    reviewer_name: z.string(),
    product_title: z.string(),
    created_at: z.string(),
  })
  .openapi("SellerReview");

export const FollowStateSchema = z
  .object({ following: z.boolean(), follower_count: z.number().int() })
  .openapi("FollowState");

export type SellerProfile = z.infer<typeof SellerProfileSchema>;
export type SellerReview = z.infer<typeof SellerReviewSchema>;

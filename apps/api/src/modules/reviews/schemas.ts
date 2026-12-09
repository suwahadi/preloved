import { z } from "@hono/zod-openapi";
import { reviewStatuses } from "@preloved/shared";
import { PaginationQuerySchema } from "../../lib/openapi";

export const ReviewBodySchema = z
  .object({
    rating: z.number().int().min(1, { error: "Rating 1–5." }).max(5, { error: "Rating 1–5." }),
    comment: z.string().trim().max(1000, { error: "Komentar maksimal 1.000 karakter." }).optional(),
  })
  .openapi("ReviewBody");

export const ReviewSchema = z
  .object({
    id: z.uuid(),
    order_number: z.string(),
    rating: z.number().int(),
    comment: z.string().nullable(),
    status: z.enum(reviewStatuses),
    created_at: z.string(),
  })
  .openapi("Review");

export const AdminReviewSchema = ReviewSchema.extend({
  hidden_reason: z.string().nullable(),
  product_title: z.string(),
  reviewer: z.object({ id: z.uuid(), name: z.string() }),
  seller: z.object({ id: z.uuid(), name: z.string(), username: z.string().nullable() }),
  report_count: z.number().int(),
}).openapi("AdminReview");

export const AdminReviewsQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(reviewStatuses).optional(),
  reported: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

export const HideReviewBodySchema = z
  .object({ reason: z.string().trim().min(5, { error: "Alasan minimal 5 karakter." }).max(1000) })
  .openapi("HideReviewBody");

export type ReviewBody = z.infer<typeof ReviewBodySchema>;
export type Review = z.infer<typeof ReviewSchema>;
export type AdminReview = z.infer<typeof AdminReviewSchema>;
export type AdminReviewsQuery = z.infer<typeof AdminReviewsQuerySchema>;

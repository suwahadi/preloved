ALTER TYPE "public"."media_purpose" ADD VALUE 'category';--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "image_media_id" uuid;
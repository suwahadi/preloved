ALTER TYPE "public"."media_purpose" ADD VALUE 'brand';--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "logo_media_id" uuid;
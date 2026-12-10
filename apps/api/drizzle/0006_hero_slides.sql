ALTER TYPE "public"."media_purpose" ADD VALUE 'hero';--> statement-breakpoint
CREATE TABLE "hero_slides" (
	"id" uuid PRIMARY KEY NOT NULL,
	"heading" varchar(80) NOT NULL,
	"body" varchar(200),
	"button_label" varchar(30),
	"button_href" varchar(300),
	"image_media_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "hero_slides_active_sort_idx" ON "hero_slides" USING btree ("is_active","sort_order");
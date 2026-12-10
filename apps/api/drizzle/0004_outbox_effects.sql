CREATE TABLE "outbox_effects" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" varchar(30) NOT NULL,
	"payload" jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "outbox_effects_pending_idx" ON "outbox_effects" USING btree ("available_at") WHERE "outbox_effects"."processed_at" is null and "outbox_effects"."failed_at" is null;--> statement-breakpoint
CREATE INDEX "outbox_effects_processed_idx" ON "outbox_effects" USING btree ("processed_at");
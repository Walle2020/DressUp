ALTER TABLE "garment" ADD COLUMN "picture" text;--> statement-breakpoint
ALTER TABLE "garment" ADD COLUMN "picture_tries" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "garment" ADD COLUMN "picture_at" timestamp with time zone;
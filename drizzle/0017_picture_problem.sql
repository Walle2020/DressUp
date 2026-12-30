ALTER TABLE "garment" ADD COLUMN "picture_problem" text;--> statement-breakpoint
-- Attempts made with the wrong request do not count.
UPDATE "garment" SET "picture_tries" = 0, "picture_at" = NULL WHERE "picture" IS NULL;
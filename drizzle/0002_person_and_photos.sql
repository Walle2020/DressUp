ALTER TABLE "garment" ADD COLUMN "pattern" text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "garment" ADD COLUMN "seen" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "age_range" text;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "runs" text DEFAULT 'average' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "style" text;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "onboarded" boolean DEFAULT false NOT NULL;
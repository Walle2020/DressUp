ALTER TABLE "profile" ADD COLUMN "mail_auto" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "mail_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "mail_through" timestamp with time zone;
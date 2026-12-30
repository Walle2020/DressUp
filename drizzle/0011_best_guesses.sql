ALTER TABLE "profile" ADD COLUMN "told" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "guessed" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "guessed_from" integer;--> statement-breakpoint
UPDATE "profile" SET "told" =
  (CASE WHEN "shop_for" <> 'all' THEN '["shopFor"]'::jsonb ELSE '[]'::jsonb END)
  || (CASE WHEN "style" IS NOT NULL THEN '["style"]'::jsonb ELSE '[]'::jsonb END)
  || (CASE WHEN "spend" IS NOT NULL THEN '["spend"]'::jsonb ELSE '[]'::jsonb END)
  || (CASE WHEN "work_formality" <> 3 THEN '["workFormality"]'::jsonb ELSE '[]'::jsonb END)
  || (CASE WHEN "age_range" IS NOT NULL THEN '["ageRange"]'::jsonb ELSE '[]'::jsonb END)
  || (CASE WHEN "runs" <> 'average' THEN '["runs"]'::jsonb ELSE '[]'::jsonb END);

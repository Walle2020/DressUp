CREATE TABLE "pick" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"situation" text NOT NULL,
	"outfits" jsonb NOT NULL,
	CONSTRAINT "pick_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "garment" ADD COLUMN "everyday" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "garment" ADD COLUMN "hex" text;--> statement-breakpoint
ALTER TABLE "pick" ADD CONSTRAINT "pick_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
UPDATE "garment" SET "everyday" = false, "kind" = CASE WHEN "kind" = 'shoes' THEN 'sneakers' ELSE "kind" END
WHERE "kind" IN ('sneakers', 'shoes', 'boots', 'sandals')
  AND concat_ws(' ', "name", "brand", "product") ~* '\m(cycling|cleats?|spin|peloton|golf|soccer|football|rugby|baseball|climbing|bowling|skat(e|ing)|spikes|ski|snowboard|wrestling|ballet|tap)\M';

CREATE TABLE "look" (
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"image" text,
	"tried_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "look_user_id_key_pk" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
ALTER TABLE "look" ADD CONSTRAINT "look_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
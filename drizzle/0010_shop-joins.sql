CREATE TABLE "shop_joins" (
	"words" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shop_joins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shop_joins" ADD CONSTRAINT "shop_joins_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
CREATE TABLE "monthly_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"month" text NOT NULL,
	"type" "category_type" NOT NULL,
	"name" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "monthly_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "reducible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "monthly_items" ADD CONSTRAINT "monthly_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "monthly_items_month_idx" ON "monthly_items" USING btree ("month");--> statement-breakpoint
-- 처음에는 보통 줄이기 쉬운 것만 골라 둔다. 화면에서 바꿀 수 있다.
UPDATE "categories" SET "reducible" = true WHERE "key" IN ('dining', 'shopping', 'leisure');

CREATE TABLE "merchant_rules" (
	"merchant_key" text PRIMARY KEY NOT NULL,
	"category_id" uuid,
	"excluded" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "key" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "merchant_key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "reviewed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "import_key" text;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_merchant_idx" ON "transactions" USING btree ("merchant_key");--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_key_unique" UNIQUE("key");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_import_key_unique" UNIQUE("import_key");
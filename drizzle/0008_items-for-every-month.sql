ALTER TABLE "monthly_items" ADD COLUMN "series_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "monthly_items" ADD COLUMN "every_month" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- 이미 적은 항목을 모든 달에 나오게 옮긴다.
-- 1) 2주마다 받는 월급은 월급날마다 한 줄씩 있었다. 이름과 금액이 같고 2주 간격인 줄은 하나면 된다.
DELETE FROM "monthly_items" a USING "monthly_items" b
WHERE a."month" = b."month" AND a."type" = b."type" AND a."name" = b."name"
  AND a."amount_cents" = b."amount_cents"
  AND a."payday" < b."payday" AND (b."payday" - a."payday") % 14 = 0;--> statement-breakpoint
-- 2) 이름이 같으면 같은 항목이다. 가장 이른 달의 금액은 모든 달에, 그 뒤의 금액은 그 달부터 적용한다.
UPDATE "monthly_items" i
SET "series_id" = s."series", "every_month" = true,
  "month" = CASE WHEN i."month" = s."start" THEN '0000-01' ELSE i."month" END
FROM (
  SELECT "id",
    first_value("series_id") OVER (PARTITION BY "type", "name" ORDER BY "month", "id") AS "series",
    min("month") OVER (PARTITION BY "type", "name") AS "start"
  FROM "monthly_items"
) s
WHERE s."id" = i."id";

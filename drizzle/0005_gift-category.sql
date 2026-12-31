-- 선물: 사람이 직접 고른 거래만 들어간다. key로 구분해 자동 분류에서 뺀다.
INSERT INTO "categories" ("key", "name", "type", "icon", "sort_order") VALUES
  ('gift', '선물', 'expense', 'gift', 95)
ON CONFLICT ("name") DO UPDATE SET "key" = 'gift', "icon" = 'gift';

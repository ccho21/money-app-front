-- 기본 생활비 카테고리. 이미 같은 이름이 있으면 그대로 둔다.
INSERT INTO "categories" ("name", "type", "icon", "sort_order") VALUES
  ('장보기', 'expense', 'cart', 10),
  ('외식·카페', 'expense', 'utensils', 20),
  ('생활용품', 'expense', 'home', 30),
  ('주거·공과금', 'expense', 'plug', 40),
  ('통신·구독', 'expense', 'wifi', 50),
  ('주유·교통', 'expense', 'fuel', 60),
  ('육아·교육', 'expense', 'graduationCap', 70),
  ('의료·약국', 'expense', 'pill', 80),
  ('쇼핑', 'expense', 'tag', 90),
  ('여가·여행', 'expense', 'plane', 100),
  ('기타', 'expense', 'circleHelp', 110)
ON CONFLICT ("name") DO NOTHING;

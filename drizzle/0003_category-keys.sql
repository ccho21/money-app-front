-- 자동 분류가 찾을 수 있게 기본 카테고리에 고정 이름표를 붙인다.
UPDATE "categories" AS c SET "key" = v.key
FROM (VALUES
  ('장보기', 'groceries'),
  ('외식·카페', 'dining'),
  ('생활용품', 'household'),
  ('주거·공과금', 'bills'),
  ('통신·구독', 'subscriptions'),
  ('주유·교통', 'transport'),
  ('육아·교육', 'kids'),
  ('의료·약국', 'health'),
  ('쇼핑', 'shopping'),
  ('여가·여행', 'leisure'),
  ('기타', 'other')
) AS v(name, key)
WHERE c."name" = v.name AND c."key" IS NULL;

import { merchantKey } from './import/merchant';

/** 사람이 합친 가게: 이름에 words의 단어가 모두 들어 있으면 name이라는 한 가게로 본다. */
export interface Join {
  words: string; // 가나다순으로 놓고 빈칸으로 이은 단어들
  name: string;
}

/** 은행이 준 이름 하나와, 그 이름으로 저장된 거래 수 */
export interface BankName {
  description: string;
  count: number;
}

export interface Rule {
  merchantKey: string;
  categoryId: string | null;
  excluded: boolean;
}

/** "HMART - FINCH" → ["HMART", "FINCH"] */
export const shopWords = (key: string): string[] => [
  ...new Set(
    key
      .split(/[^\p{L}\p{N}&'.-]+/u)
      .map((w) => w.replace(/^[.'-]+|[.'-]+$/g, ''))
      .filter(Boolean)
  ),
];

// 도시, 주, 흔한 말은 어느 가게인지 알려주지 않아서 고르라고 보여주지 않는다.
const COMMON = new Set(
  (
    'TORONTO NORTH YORK MARKHAM VAUGHAN MISSISSAUGA SCARBOROUGH THORNHILL RICHMOND HILL ' +
    'VANCOUVER MONTREAL OTTAWA ON QC BC AB CA CANADA THE AND INC CO LTD SAN FRANCISCO DOWNTOWN'
  ).split(' ')
);
export const tellsShop = (word: string) => word.length > 1 && !COMMON.has(word);

/** 이름에 맞는 합치기를 한 번 적용한다. 단어가 많이 맞는 것이 먼저다. */
function joinOnce(name: string, joins: Join[]): string {
  const has = new Set(shopWords(name));
  const [join] = joins
    .map((j) => ({ ...j, parts: j.words.split(' ') }))
    .filter((j) => j.parts.every((w) => has.has(w)))
    .sort((a, b) => b.parts.length - a.parts.length || (a.words < b.words ? -1 : 1));
  return join?.name ?? name;
}

/** 자동으로 정한 이름에 사람이 합친 것을 적용한다. 합친 이름이 또 합쳐졌으면 끝까지 따라간다. */
export function shopName(key: string, joins: Join[]): string {
  const seen = new Set<string>();
  let name = key;
  while (!seen.has(name)) {
    seen.add(name);
    name = joinOnce(name, joins);
  }
  return name;
}

/** 거래에 저장할 가게 이름 */
export const shopOf = (description: string, joins: Join[]) =>
  shopName(merchantKey(description), joins);

/** 합치면 무엇이 한 가게가 되는지 미리 계산한다. 저장할 때도 이 결과를 그대로 쓴다. */
export function planJoin(join: Join, names: BankName[], joins: Join[], rules: Rule[]) {
  const next = [...joins, join];
  const members = names
    .filter((n) => shopOf(n.description, next) === join.name)
    .map((n) => ({ ...n, from: shopOf(n.description, joins) }));
  const shops = [...Map.groupBy(members, (m) => m.from)]
    .map(([name, list]) => ({
      name,
      count: list.reduce((n, m) => n + m.count, 0),
      descriptions: list.map((m) => m.description),
    }))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));

  // 합친 가게의 자동 분류: 그 이름의 규칙이 있으면 그대로, 없으면 모두 같을 때만 물려받는다.
  const theirs = rules.filter((r) => shops.some((s) => s.name === r.merchantKey));
  const own = theirs.find((r) => r.merchantKey === join.name);
  const agree = new Set(theirs.map((r) => `${r.categoryId} ${r.excluded}`)).size === 1;
  return {
    join,
    shops,
    count: shops.reduce((n, s) => n + s.count, 0),
    rule: own ?? (agree ? theirs[0] : undefined),
    rulesDiffer: !own && theirs.length > 0 && !agree,
    // 같은 단어를 이미 다르게 합쳤거나, 합친 이름이 다른 가게로 넘어가면 합칠 수 없다.
    taken: joins.some((j) => j.words === join.words) || joinOnce(join.name, next) !== join.name,
  };
}

/**
 * 목록에서 가게를 고르면 켜 둘, 두 이름에 함께 있는 단어(번호). 새 지점도 저절로 합쳐지게 한다.
 * 한쪽 이름의 첫 단어일 때만 고른다. COFFEE나 DRUG MART처럼 뒤에 붙는 말은 다른 가게도 쓴다.
 */
export function sharedWords(description: string, shop: string): number[] {
  const known = (key: string) => shopWords(key).filter((w) => !COMMON.has(w));
  const words = shopWords(merchantKey(description));
  const theirs = known(shop);
  const shared = words.filter((w) => theirs.includes(w));
  const leads = [known(merchantKey(description))[0], theirs[0]].some((w) => shared.includes(w));
  return leads && shared.some((w) => w.length > 2) ? shared.map((w) => words.indexOf(w)) : [];
}

/**
 * 고른 단어(번호)와 합칠 가게로 저장할 값을 만든다. 가게만 골랐으면 이름의 단어를 모두 쓴다.
 * 고른 가게의 이름에도 있는 단어면 그 단어가 새 이름이다: IKEA NORTH YORK + IKEA DOWNTOWN → IKEA
 */
export function readJoin(description: string, picked: number[], target?: string): Join | null {
  const words = shopWords(merchantKey(description));
  const chosen = words.filter((_, i) => picked.includes(i));
  const used = chosen.length || !target ? chosen : words;
  if (used.length === 0) return null;
  const covered = !target || used.every((w) => shopWords(target).includes(w));
  return { words: used.toSorted().join(' '), name: covered ? used.join(' ') : target };
}

/** 이 거래의 단어마다, 그 단어로 합치면 함께 묶일 다른 거래 수 */
export function joinableWords(description: string, names: BankName[], joins: Join[]) {
  const shop = shopOf(description, joins);
  return shopWords(merchantKey(description)).flatMap((word, index) => {
    if (!tellsShop(word)) return [];
    const plan = planJoin({ words: word, name: word }, names, joins, []);
    const others = plan.shops.filter((s) => s.name !== shop);
    return [{ word, index, others: others.reduce((n, s) => n + s.count, 0) }];
  });
}

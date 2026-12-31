const PROCESSOR = /^(SQ|TST|SP|PAYPAL|PP)\s*\*\s*/;
const CITY_PROVINCE =
  /\s+(TORONTO|NORTH YORK|MARKHAM|VAUGHAN|MISSISSAUGA|SCARBOROUGH|THORNHILL|RICHMOND HILL)?\s*(ON|QC|BC|AB)?\s*$/;

/** "TIM HORTONS #1180 TORONTO ON" → "TIM HORTONS". 지점이 달라도 같은 가맹점으로 묶는다. */
export function merchantKey(description: string): string {
  const name = description.toUpperCase().replace(PROCESSOR, '').trim();
  const key = name
    .replace(/[#*\d].*$/, '')
    .replace(CITY_PROVINCE, '')
    .trim();
  return key.length > 2 ? key : name;
}

/** 여러 종류를 파는 곳은 살 때마다 카테고리가 달라서 자동 분류하지 않는다. */
export function isMixedMerchant(description: string): boolean {
  return /\b(COSTCO|AMAZON|AMZN|WALMART|WAL-MART|DOLLARAMA)\b/i.test(description);
}

// 값은 categories.key. 이름을 바꿔도 key는 그대로라 계속 연결된다.
const KEYWORDS: [string, RegExp][] = [
  ['transport', /\b(ESSO|SHELL|PETRO[- ]?CANADA|PIONEER|ULTRAMAR|HUSKY|PRESTO|UBER(?! ?\*? ?EATS)|LYFT|GREEN P|407 ETR)\b/],
  ['dining', /\b(TIM HORTONS|STARBUCKS|MCDONALD'?S|UBER ?\*? ?EATS|DOORDASH|SKIP ?THE ?DISHES|SUBWAY|A&W|TACO BELL|RESTAURANT|CAFE|SUSHI|PIZZA)\b/],
  ['bills', /\b(TORONTO HYDRO|HYDRO ONE|ALECTRA|ENBRIDGE|INSURANCE)\b/],
  ['subscriptions', /\b(ROGERS|BELL|TELUS|FIDO|KOODO|FREEDOM MOBILE|NETFLIX|SPOTIFY|DISNEY PLUS|YOUTUBE|APPLE\.COM|ADOBE|ANTHROPIC|CLAUDE|OPENAI)\b/],
  ['groceries', /\b(LOBLAWS?|NO FRILLS|METRO|H ?MART|GALLERIA|PAT CENTRAL|FARM BOY|SOBEYS|FRESHCO|LONGO'?S|T&T)\b/],
  ['health', /\b(SHOPPERS DRUG|REXALL|PHARMACY|DENTAL|CLINIC)\b/],
  ['kids', /\b(DAYCARE|CHILD ?CARE|TOYS ?R ?US|MASTERMIND)\b/],
  ['household', /\b(IKEA|CANADIAN TIRE|HOME DEPOT|HOMESENSE)\b/],
  ['shopping', /\b(WINNERS|INDIGO|UNIQLO|H&M|OLD NAVY)\b/],
  ['leisure', /\b(CINEPLEX|AIR CANADA|AIRBNB|EXPEDIA|HOTEL)\b/],
];

export function guessCategoryKey(description: string): string | null {
  if (isMixedMerchant(description)) return null;
  const upper = description.toUpperCase();
  return KEYWORDS.find(([, re]) => re.test(upper))?.[0] ?? null;
}

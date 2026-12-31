const PROCESSOR = /^(SQ|TST|SP|PAYPAL|PP)\s*\*\s*/;
const CITY_PROVINCE =
  /\s+(TORONTO|NORTH YORK|MARKHAM|VAUGHAN|MISSISSAUGA|SCARBOROUGH|THORNHILL|RICHMOND HILL)?[\s,]*(ON|QC|BC|AB)?[\s,.-]*$/;
// 교통카드 이름 뒤에는 탈 때마다 다른 글자가 붙는다: "PRESTO APPL/X1Y2Z3"
const PRESTO = /^PRESTO\s+(APPL|FARE)\/.*$/;

/**
 * "TIM HORTONS #1180 TORONTO ON" → "TIM HORTONS". 지점이 달라도 같은 가맹점으로 묶는다.
 * 규칙을 바꾸면 이미 저장한 거래와 자동 분류 규칙의 이름도 옮긴다.
 */
export function merchantKey(description: string): string {
  const name = description.toUpperCase().replace(PROCESSOR, '').trim();
  const key = name
    .replace(PRESTO, 'PRESTO')
    .replace(/[#*\d].*$/, '')
    .replace(CITY_PROVINCE, '')
    .replace(/\s*[,-][\s,.-]*$/, '')
    .trim();
  return key.length > 2 ? key : name;
}

/** 여러 종류를 파는 곳은 살 때마다 카테고리가 달라서 자동 분류하지 않는다. */
export function isMixedMerchant(description: string): boolean {
  return /\b(COSTCO|AMAZON|AMZN|WALMART|WAL-MART|DOLLARAMA)\b/i.test(description);
}

/** 가게 이름만 넣은 검색 주소. 카드, 날짜, 금액은 넣지 않는다. */
export function webSearchUrl(description: string): string {
  const name = description
    .replace(/^(SQ|TST|PAYPAL|PP)\s*[*-]\s*|^SP\s+/i, '')
    .replace(/\*\S+/g, ' ') // 주문 번호
    .replace(/\s+/g, ' ')
    .trim();
  return `https://www.google.com/search?${new URLSearchParams({ q: name })}`;
}

/** 카드 내역 앞에 붙는 결제 회사 표시로 알 수 있는 것 */
export function terminalHint(description: string): string | null {
  if (/^SQ\s*\*/i.test(description)) return 'SQ로 시작하면 보통 Square 단말기를 쓰는 작은 가게예요.';
  if (/^TST\s*[*-]/i.test(description)) return 'TST로 시작하면 보통 식당이나 카페예요.';
  if (/^SP\s/i.test(description)) return 'SP로 시작하면 보통 Shopify로 만든 온라인 쇼핑몰이에요.';
  if (/^(PAYPAL|PP)\s*\*/i.test(description)) return 'PayPal로 결제한 거래예요. PayPal 내역에서 찾아보세요.';
  return null;
}

/** 선물은 사람이 직접 고른 거래만 들어간다. 규칙을 만들지 않고 다른 거래도 바꾸지 않는다. */
export const isManualCategory = (key?: string | null) => key === 'gift';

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

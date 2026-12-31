import {
  guessCategoryKey,
  isManualCategory,
  isMixedMerchant,
  merchantKey,
  terminalHint,
  webSearchUrl,
} from '@/lib/import/merchant';
import { comparison, missing } from '@/lib/compare';
import {
  ALWAYS,
  changeItem,
  household,
  itemsFor,
  paidThreeTimes,
  percent,
  type ItemRow,
} from '@/lib/household';
import { formatCents, parseCents } from '@/lib/money';
import {
  currentMonth,
  everyTwoWeeks,
  isMonth,
  monthRange,
  periodLabel,
  shiftMonth,
  weekday,
} from '@/lib/month';
import { findRepeats } from '@/lib/repeats';
import { readScope } from '@/lib/scope';
import { isAllowedEmail } from '@/server/allowlist';

let seen: string | undefined;
jest.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (seen ? { value: seen } : undefined) }),
}));

describe('merchants', () => {
  it('groups branches of the same merchant', () => {
    expect(merchantKey('TIM HORTONS #1180 TORONTO ON')).toBe('TIM HORTONS');
    expect(merchantKey('Hana Kitchen North York ON')).toBe('HANA KITCHEN');
    expect(merchantKey('SQ *LITTLE CAFE')).toBe('LITTLE CAFE');
    expect(merchantKey('7-ELEVEN 332')).toBe('7-ELEVEN 332');
  });

  it('guesses only what it knows', () => {
    expect(guessCategoryKey('UBER EATS TORONTO')).toBe('dining');
    expect(guessCategoryKey('UBER TRIP')).toBe('transport');
    expect(guessCategoryKey('TACO BELL 12')).toBe('dining');
    expect(guessCategoryKey('HANA KITCHEN')).toBeNull();
    expect(guessCategoryKey('COSTCO WHOLESALE')).toBeNull();
    expect(isMixedMerchant('AMZN MKTP CA*Z81')).toBe(true);
  });

  it('searches the web by shop name only', () => {
    const q = (d: string) => new URL(webSearchUrl(d)).searchParams.get('q');
    expect(q('TST-Terrace Price Toronto ON')).toBe('Terrace Price Toronto ON');
    expect(q('SQ *LITTLE CAFE   York ON')).toBe('LITTLE CAFE York ON');
    expect(q('SP TOYSHOP.COM PALO ALTO CA')).toBe('TOYSHOP.COM PALO ALTO CA');
    expect(q('Amazon.ca*AB12CD34 TORONTO ON')).toBe('Amazon.ca TORONTO ON');
    expect(q('100 Sample Mall Toronto ON')).toBe('100 Sample Mall Toronto ON');
    expect(terminalHint('TST-Terrace Price')).toContain('식당');
    expect(terminalHint('SPORT CHEK')).toBeNull();
  });

  it('never sorts gifts automatically', () => {
    expect(isManualCategory('gift')).toBe(true);
    expect(isManualCategory('shopping')).toBe(false);
    expect(isManualCategory(null)).toBe(false);
    expect(guessCategoryKey('GIFTCARD FOR HANA KITCHEN')).toBeNull();
    expect(guessCategoryKey('THE GIFT SHOP')).toBeNull();
  });
});

describe('money', () => {
  it('keeps cents exact', () => {
    expect(parseCents('45.10')).toBe(4510);
    expect(parseCents('$1,234.56')).toBe(123456);
    expect(parseCents('(12.00)')).toBe(-1200);
    expect(parseCents('')).toBeNull();
    expect(parseCents('12abc')).toBeNull();
    expect(formatCents(-123456)).toBe('−$1,234.56');
  });
});

describe('months', () => {
  it('crosses years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2028-02').to).toBe('2028-02-29');
    expect(isMonth('2026-13')).toBe(false);
  });

  it('names a period, with the second year only when it changes', () => {
    expect(periodLabel({ from: '2026-11-15', to: '2026-12-04' })).toBe('2026년 11/15 ~ 12/4');
    expect(periodLabel({ from: '2025-12-30', to: '2026-01-05' })).toBe('2025년 12/30 ~ 2026년 1/5');
    expect(periodLabel({ from: '2026-12-05', to: '2026-12-05' })).toBe('2026년 12/5');
  });

  it('finds every other week in a month, from any one of the days', () => {
    const december = ['2026-12-04', '2026-12-18'];
    for (const day of [...december, '2027-01-01', '2026-06-05', '2028-01-14']) {
      expect(everyTwoWeeks(day, '2026-12')).toEqual(december);
    }
    expect(everyTwoWeeks('2026-12-18', '2027-01')).toEqual(['2027-01-01', '2027-01-15', '2027-01-29']);
    expect(everyTwoWeeks('2027-01-29', '2027-02')).toEqual(['2027-02-12', '2027-02-26']);
    // 서머타임이 바뀌는 달에도 하루씩 밀리지 않는다.
    expect(everyTwoWeeks('2027-02-26', '2027-03')).toEqual(['2027-03-12', '2027-03-26']);
    expect(everyTwoWeeks('2027-10-22', '2027-11')).toEqual(['2027-11-05', '2027-11-19']);
  });

  it('names the weekday without shifting the date', () => {
    expect(weekday('2026-12-29')).toBe('화');
    expect(weekday('2027-01-01')).toBe('금');
  });

  it('uses Toronto time', () => {
    expect(currentMonth(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12');
  });
});

describe('isAllowedEmail', () => {
  const list = 'Mom@gmail.com, dad@gmail.com';

  it('ignores case and spaces, and rejects everyone else', () => {
    expect(isAllowedEmail('mom@gmail.com', list)).toBe(true);
    expect(isAllowedEmail('om@gmail.com', list)).toBe(false);
    expect(isAllowedEmail('mom@gmail.com.evil.com', list)).toBe(false);
  });

  it('lets no one in when the list is empty', () => {
    expect(isAllowedEmail('mom@gmail.com', '')).toBe(false);
    expect(isAllowedEmail(undefined, ',')).toBe(false);
  });
});

describe('what to show', () => {
  const scope = (p: Record<string, string> = {}) => readScope(Promise.resolve(p), '2026-12');

  it('names a shop by one of its charges, never by text from the address', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect((await scope({ shop: id })).shop).toBe(id);
    expect((await scope({ shop: 'TIM HORTONS' })).shop).toBeUndefined();
  });

  it('opens the month last seen, unless the address names one', async () => {
    seen = undefined;
    expect((await scope()).month).toBe('2026-12');
    seen = '2026-10';
    expect((await scope()).month).toBe('2026-10');
    expect((await scope({ month: '2026-11' })).month).toBe('2026-11');
    seen = 'nonsense';
    expect((await scope()).month).toBe('2026-12');
  });

  it('opens the dates picked in the address, then the ones last seen', async () => {
    seen = '2026-10';
    const range = { from: '2026-11-15', to: '2026-12-14' };
    expect(await scope(range)).toMatchObject({ range, period: range, when: range, month: '2026-12' });
    seen = '2026-11-15~2026-12-14';
    expect(await scope()).toMatchObject({ range, period: range });
    // 달을 고르면 기억해 둔 기간보다 먼저다.
    expect(await scope({ month: '2026-10' })).toMatchObject({
      range: undefined,
      month: '2026-10',
      when: { month: '2026-10' },
      period: { from: '2026-10-01', to: '2026-10-31' },
    });
  });

  it('puts swapped dates in order, and reads a whole month as that month', async () => {
    seen = undefined;
    expect((await scope({ from: '2026-12-14', to: '2026-11-15' })).range).toEqual({
      from: '2026-11-15',
      to: '2026-12-14',
    });
    const whole = await scope({ from: '2026-11-01', to: '2026-11-30' });
    expect(whole).toMatchObject({ month: '2026-11', range: undefined });
  });

  it('ignores dates that do not exist', async () => {
    seen = '2026-02-31~2026-03-05';
    expect(await scope()).toMatchObject({ month: '2026-12', range: undefined });
    seen = undefined;
    for (const from of ['2026-02-31', '', '1; drop', '0000-01-01']) {
      expect((await scope({ from, to: '2026-12-14' })).range).toBeUndefined();
    }
    expect((await scope({ from: '2026-12-01', month: '2026-10' })).month).toBe('2026-10');
  });

  it('goes back only to a page it knows', async () => {
    expect((await scope({ back: 'monthly' })).back).toBe('monthly');
    expect((await scope({ back: 'https://example.com' })).back).toBeUndefined();
    expect((await scope()).back).toBeUndefined();
  });

  it('looks at every month only while searching', async () => {
    expect((await scope({ all: '1' })).everyMonth).toBe(false);
    expect((await scope({ all: '1', q: '생일' })).everyMonth).toBe(true);
  });
});

describe('comparing with the month before', () => {
  const card = (first: string | null, last: string | null, name = 'A') => ({ name, first, last });

  it('stops the month before at the same day while this month is still coming in', () => {
    const cards = [card('2025-01-02', '2026-12-23'), card('2025-01-02', '2026-12-29', 'B')];
    expect(comparison('2026-12', cards)).toEqual({ through: '2026-11-29', partial: [] });
    expect(comparison('2026-12', [card('2025-01-02', '2026-12-30')]).through).toBeUndefined();
    expect(comparison('2026-11', cards).through).toBeUndefined();
  });

  it('uses whole months when either month has ended', () => {
    expect(comparison('2026-02', [card('2025-01-02', '2026-02-28')]).through).toBeUndefined();
    expect(comparison('2026-03', [card('2025-01-02', '2026-03-29')]).through).toBeUndefined();
    expect(comparison('2027-01', [card('2025-01-02', '2027-01-05')]).through).toBe('2026-12-05');
  });

  it('does not compare with a month where a card has no early charges', () => {
    const cards = [card('2021-09-22', '2026-12-23'), card('2026-09-27', '2026-12-29', 'B')];
    const names = (month: string) => comparison(month, cards).partial.map((c) => c.name);
    expect(names('2026-10')).toEqual(['B']);
    expect(names('2026-09')).toEqual(['B']);
    expect(names('2026-08')).toEqual([]);
    expect(names('2026-11')).toEqual([]);
    expect(comparison('2026-11', [card(null, null)])).toEqual({ through: undefined, partial: [] });
  });
});

describe('picked dates without all their charges', () => {
  const cards = [
    { name: 'A', first: '2021-09-22', last: '2026-12-23' },
    { name: 'B', first: '2026-09-27', last: '2026-12-29' },
  ];

  it('names cards that start later, and the last day there is', () => {
    expect(missing({ from: '2026-09-01', to: '2026-12-31' }, cards)).toEqual({
      partial: [{ name: 'B', first: '2026-09-27' }],
      through: '2026-12-29',
    });
    expect(missing({ from: '2026-09-27', to: '2026-12-29' }, cards)).toEqual({
      partial: [],
      through: undefined,
    });
    const none = [{ name: 'C', first: null, last: null }];
    expect(missing({ from: '2026-09-01', to: '2026-12-31' }, none)).toEqual({
      partial: [],
      through: undefined,
    });
  });
});

describe('monthly household', () => {
  it('takes card and other spending from what came in', () => {
    const items = [
      { type: 'income' as const, cents: 400000 },
      { type: 'income' as const, cents: 400000 },
      { type: 'expense' as const, cents: 290000 },
    ];
    expect(household(items, 320000)).toEqual({
      income: 800000, other: 290000, spent: 610000, left: 190000,
    });
    expect(household([], 320000)).toEqual({ income: 0, other: 0, spent: 320000, left: -320000 });
    expect(percent(190000, 800000)).toBe(24);
    expect(percent(100, 0)).toBeNull();
  });
});

describe('household items across months', () => {
  const next = (cents: number, payday: string | null = null, name = '월급') => ({
    seriesId: 'a', type: 'income' as const, name, cents, payday,
  });
  const at = (month: string, reach: 'all' | 'from' | 'only', day: string | null = null) => ({
    month, reach, day,
  });
  const lines = (rows: ItemRow[], month: string) =>
    itemsFor(rows, month).map((i) => (i.payday ? `${i.payday.slice(5)} ${i.cents}` : i.cents));

  it('shows an item in every month, before and after the one it was typed in', () => {
    const rows = changeItem([], next(400), at('2026-12', 'all'));
    expect(rows).toEqual([{ ...next(400), month: ALWAYS, everyMonth: true }]);
    for (const month of ['2021-01', '2026-11', '2026-12', '2027-05']) {
      expect(lines(rows, month)).toEqual([400]);
    }
  });

  it('keeps the past when an amount changes from a month on', () => {
    let rows = changeItem([], next(400), at('2026-12', 'all'));
    rows = changeItem(rows, next(450), at('2027-03', 'from'));
    expect(['2026-12', '2027-02', '2027-03', '2027-09'].map((m) => lines(rows, m)[0])).toEqual([
      400, 400, 450, 450,
    ]);
    // 더 앞의 달부터 바꾸면 그 뒤의 금액도 모두 바뀐다.
    rows = changeItem(rows, next(420), at('2027-01', 'from'));
    expect(['2026-12', '2027-01', '2027-03'].map((m) => lines(rows, m)[0])).toEqual([400, 420, 420]);
    rows = changeItem(rows, next(500), at('2027-03', 'all'));
    expect(['2026-12', '2027-01', '2027-09'].map((m) => lines(rows, m)[0])).toEqual([500, 500, 500]);
  });

  it('changes or removes one month only', () => {
    let rows = changeItem([], next(400), at('2026-12', 'all'));
    rows = changeItem(rows, next(300), at('2026-11', 'only'));
    expect(itemsFor(rows, '2026-11')).toMatchObject([{ cents: 300, only: true }]);
    expect(itemsFor(rows, '2026-12')).toMatchObject([{ cents: 400, only: false }]);
    rows = changeItem(rows, next(0), at('2026-10', 'only'));
    expect(lines(rows, '2026-10')).toEqual([]);
    // 따로 적은 달은 나머지를 바꿔도 그대로 남고, 이름만 따라간다.
    rows = changeItem(rows, next(500, null, '새 이름'), at('2026-12', 'all'));
    expect(itemsFor(rows, '2026-11')).toMatchObject([{ cents: 300, name: '새 이름' }]);
    expect(lines(rows, '2026-10')).toEqual([]);
    expect(lines(rows, '2026-09')).toEqual([500]);
    // 그 달에서 "모든 달"을 고르면 그 달도 함께 바뀐다.
    expect(lines(changeItem(rows, next(600), at('2026-11', 'all')), '2026-11')).toEqual([600]);
  });

  it('writes something for one month only', () => {
    const rows = changeItem([], next(90), at('2026-12', 'only'));
    expect([lines(rows, '2026-11'), lines(rows, '2026-12'), lines(rows, '2027-01')]).toEqual([
      [], [90], [],
    ]);
    expect(changeItem(rows, next(0), at('2026-12', 'only'))).toEqual([]);
    expect(lines(changeItem(rows, next(90), at('2026-12', 'all')), '2026-11')).toEqual([90]);
  });

  it('stops an item from a month on, or everywhere', () => {
    const rows = changeItem([], next(400), at('2026-12', 'all'));
    const stopped = changeItem(rows, next(0), at('2027-02', 'from'));
    expect([lines(stopped, '2027-01'), lines(stopped, '2027-02'), lines(stopped, '2028-01')]).toEqual([
      [400], [], [],
    ]);
    expect(changeItem(stopped, next(0), at('2026-12', 'all'))).toEqual([]);
    // 이 달부터 적은 항목을 그 달부터 지우면 아무것도 남지 않는다.
    const later = changeItem([], next(50), at('2027-02', 'from'));
    expect(changeItem(later, next(0), at('2027-02', 'from'))).toEqual([]);
  });

  it('works out paydays every two weeks in any month', () => {
    let rows = changeItem([], next(200, '2026-12-18'), at('2026-12', 'all'));
    expect(lines(rows, '2026-11')).toEqual(['11-06 200', '11-20 200']);
    expect(lines(rows, '2027-01')).toEqual(['01-01 200', '01-15 200', '01-29 200']);
    expect(paidThreeTimes(itemsFor(rows, '2027-01'))).toBe(true);
    expect(paidThreeTimes(itemsFor(rows, '2026-11'))).toBe(false);

    rows = changeItem(rows, next(165), at('2027-01', 'only', '2027-01-15'));
    expect(lines(rows, '2027-01')).toEqual(['01-01 200', '01-15 165', '01-29 200']);
    rows = changeItem(rows, next(0), at('2027-01', 'only', '2027-01-29'));
    expect(lines(rows, '2027-01')).toEqual(['01-01 200', '01-15 165']);
    rows = changeItem(rows, next(210, '2026-12-04'), at('2026-12', 'from'));
    expect(lines(rows, '2027-01')).toEqual(['01-01 210', '01-15 165']);
    // 월급날이 바뀌면 예전 날짜에 따로 적은 금액은 쓰지 않는다.
    rows = changeItem(rows, next(210, '2026-12-11'), at('2026-12', 'from'));
    expect(lines(rows, '2027-01')).toEqual(['01-08 210', '01-22 210']);
    rows = changeItem(rows, next(450), at('2027-01', 'from'));
    expect([lines(rows, '2026-12'), lines(rows, '2027-01')]).toEqual([
      ['12-11 210', '12-25 210'], [450],
    ]);
  });

  it('puts the biggest first and keeps the same pay together', () => {
    const row = (seriesId: string, cents: number, payday: string | null = null) => ({
      ...next(cents, payday, seriesId), seriesId, month: ALWAYS, everyMonth: true,
    });
    let rows = [row('b', 150, '2026-12-04'), row('c', 100), row('a', 400)];
    rows = [...rows, { ...row('b', 90, '2026-12-18'), month: '2026-12', everyMonth: false }];
    expect(itemsFor(rows, '2026-12').map((i) => i.cents)).toEqual([400, 150, 90, 100]);
  });
});

describe('charges that may be made twice', () => {
  let n = 0;
  const charge = (date: string, more: object = {}) => ({
    id: String(++n).padStart(3, '0'), date: `2026-${date}`, merchantKey: 'TOY BARN', cents: 4500,
    card: 'BMO', categoryKey: 'kids' as string | null, repeat: null as string | null, ...more,
  });
  const asked = (...charges: ReturnType<typeof charge>[]) =>
    findRepeats(charges).map((r) => `${r.earlier.date.slice(5)}>${r.charge.date.slice(5)} ${r.reason}`);

  it('asks about the same shop and amount within three days', () => {
    expect(asked(charge('12-01'), charge('12-04'))).toEqual(['12-01>12-04 3일 사이에 같은 카드로 두 번']);
    expect(asked(charge('12-31'), charge('12-31'))).toEqual(['12-31>12-31 같은 날 같은 카드로 두 번']);
    expect(asked(charge('11-30'), charge('12-01', { card: 'PC' }))).toEqual([
      '11-30>12-01 1일 사이에 다른 카드로 두 번',
    ]);
    expect(asked(charge('12-01'), charge('12-05'))).toEqual([]);
    expect(asked(charge('12-01'), charge('12-01', { cents: 4501 }))).toEqual([]);
    expect(asked(charge('12-01'), charge('12-01', { merchantKey: 'POP SHOP' }))).toEqual([]);
  });

  it('asks once for each extra charge', () => {
    expect(asked(charge('12-01'), charge('12-01'), charge('12-02'))).toHaveLength(2);
  });

  it('asks when a subscription comes back before its month is over', () => {
    const sub = { categoryKey: 'subscriptions' };
    expect(asked(charge('12-01', sub), charge('12-12', sub))).toEqual([
      '12-01>12-12 11일 사이에 같은 카드로 두 번',
    ]);
    // 다달이 내면 짧은 달에는 28일 만에 나온다.
    expect(asked(charge('02-01', sub), charge('03-01', sub), charge('03-29', sub))).toEqual([]);
    expect(asked(charge('12-01'), charge('12-12'))).toEqual([]);
  });

  it('does not ask about something bought all the time, unless twice in a day', () => {
    const coffee = ['01', '02', '04', '07', '08', '10'].map((d) => charge(`12-${d}`));
    expect(asked(...coffee)).toEqual([]);
    expect(asked(...coffee, charge('12-08', { card: 'PC' }))).toEqual([]);
    expect(asked(...coffee, charge('12-08'))).toEqual(['12-08>12-08 같은 날 같은 카드로 두 번']);
    // 두 번씩 두 차례는 아직 습관이 아니다.
    expect(asked(charge('03-01'), charge('03-02'), charge('06-01'), charge('06-03'))).toHaveLength(2);
  });

  it('remembers what was called normal', () => {
    const normal = charge('03-02', { repeat: 'normal' });
    expect(asked(charge('03-01'), normal)).toEqual([]);
    expect(asked(charge('03-01'), normal, charge('06-01'), charge('06-03'))).toEqual([]);
    expect(asked(charge('03-01'), normal, charge('06-01'), charge('06-01'))).toHaveLength(1);
  });
});

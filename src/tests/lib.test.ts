import {
  guessCategoryKey,
  isManualCategory,
  isMixedMerchant,
  merchantKey,
  terminalHint,
  webSearchUrl,
} from '@/lib/import/merchant';
import { comparison } from '@/lib/compare';
import { household, percent } from '@/lib/household';
import { formatCents, parseCents } from '@/lib/money';
import { currentMonth, isMonth, monthRange, shiftMonth, weekday } from '@/lib/month';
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
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', before: '2027-01-01' });
    expect(isMonth('2026-13')).toBe(false);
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

  it('opens the month last seen, unless the address names one', async () => {
    seen = undefined;
    expect((await scope()).month).toBe('2026-12');
    seen = '2026-10';
    expect((await scope()).month).toBe('2026-10');
    expect((await scope({ month: '2026-11' })).month).toBe('2026-11');
    seen = 'nonsense';
    expect((await scope()).month).toBe('2026-12');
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

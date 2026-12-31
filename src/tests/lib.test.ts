import {
  guessCategoryKey,
  isManualCategory,
  isMixedMerchant,
  merchantKey,
  terminalHint,
  webSearchUrl,
} from '@/lib/import/merchant';
import { formatCents, parseCents } from '@/lib/money';
import { currentMonth, isMonth, monthRange, shiftMonth, weekday } from '@/lib/month';
import { isAllowedEmail } from '@/server/allowlist';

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

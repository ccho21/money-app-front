import { merchantKey } from '@/lib/import/merchant';
import {
  joinableWords,
  planJoin,
  readJoin,
  sharedWords,
  shopName,
  shopOf,
} from '@/lib/shops';

const names = [
  { description: 'IKEA NORTH YORK NORTH YORK ON', count: 5 },
  { description: 'IKEA TORONTO DOWNTOWN TORONTO, ON', count: 3 },
  { description: 'H MART TORONTO ON', count: 4 },
  { description: 'HMART - FINCH', count: 1 },
  { description: 'TOY MART CANADA CO. VANCOUVER BC', count: 2 },
];
const ikea = { words: 'IKEA', name: 'IKEA' };
const rule = (merchantKey: string, categoryId: string) => ({ merchantKey, categoryId, excluded: false });

describe('automatic shop names', () => {
  it('ignores the comma some cards put after the city', () => {
    expect(merchantKey('APPLE.COM/BILL TORONTO, ON')).toBe('APPLE.COM/BILL');
    expect(merchantKey('APPLE.COM/BILL TORONTO ON')).toBe('APPLE.COM/BILL');
    expect(merchantKey('MAPLE BAKERY CONCORD, ON')).toBe('MAPLE BAKERY CONCORD');
    expect(merchantKey('GALAXY, INC. SAN FRANCISCO, CA -.')).toBe('GALAXY, INC. SAN FRANCISCO, CA');
    expect(merchantKey('BLUE CO.')).toBe('BLUE CO.');
  });

  it('ignores the letters Presto adds to every ride', () => {
    expect(merchantKey('PRESTO APPL/X1Y2Z3 TORONTO ON')).toBe('PRESTO');
    expect(merchantKey('PRESTO FARE/ABCDEFG')).toBe('PRESTO');
    expect(merchantKey('PRESTO PIZZA TORONTO ON')).toBe('PRESTO PIZZA');
  });
});

describe('joined shops', () => {
  it('joins by whole words, so a new branch joins by itself', () => {
    expect(shopOf('IKEA VAUGHAN 372 VAUGHAN ON', [ikea])).toBe('IKEA');
    expect(shopOf('IKEAWORLD TORONTO ON', [ikea])).toBe('IKEAWORLD');
  });

  it('follows a shop that was joined again, and never runs forever', () => {
    const joins = [{ words: 'HMART', name: 'H MART' }, { words: 'MART', name: 'MART' }];
    expect(shopName('HMART - FINCH', joins)).toBe('MART');
    expect(shopName('A', [{ words: 'A', name: 'B' }, { words: 'B', name: 'A' }])).toBe('A');
  });

  it('uses the join with more matching words first', () => {
    const joins = [{ words: 'MART', name: 'MART' }, { words: 'MART TOY', name: 'TOYS' }];
    expect(shopName('TOY MART CANADA', joins)).toBe('TOYS');
  });

  it('shows what will be joined before saving', () => {
    const plan = planJoin(ikea, names, [], []);
    expect(plan.shops.map((s) => [s.name, s.count])).toEqual([
      ['IKEA NORTH YORK', 5],
      ['IKEA TORONTO DOWNTOWN', 3],
    ]);
    expect(plan).toMatchObject({ count: 8, taken: false });
  });

  it('reads the picked words, or the whole name when only a shop is picked', () => {
    expect(readJoin('HMART - FINCH', [0], 'H MART')).toEqual({ words: 'HMART', name: 'H MART' });
    expect(readJoin('HMART - FINCH', [], 'H MART')?.words).toBe('FINCH HMART');
    expect(readJoin('HMART - FINCH', [])).toBeNull();
    expect(readJoin('HMART - FINCH', [9])).toBeNull();
  });

  it('turns on the words both names have when a shop is picked from the list', () => {
    const ny = names[0].description;
    expect(sharedWords(ny, 'IKEA TORONTO DOWNTOWN')).toEqual([0]);
    expect(readJoin(ny, [0], 'IKEA TORONTO DOWNTOWN')).toEqual(ikea);
    expect(sharedWords('H MART EXPRESS', 'H MART')).toEqual([0, 1]);
    expect(sharedWords('WWW COSTCO CA OTTAWA', 'COSTCO WHOLESALE W')).toEqual([1]);
  });

  it('leaves words alone that many shops use, and cities', () => {
    expect(sharedWords('HMART - FINCH', 'H MART')).toEqual([]);
    expect(sharedWords('MAPLE COFFEE SHOP', 'CEDAR COFFEE')).toEqual([]);
    expect(sharedWords('MAIN DRUG MART', 'CORNER DRUG MART')).toEqual([]);
    expect(sharedWords('SP LAMPS', 'SP TOYS')).toEqual([]);
    expect(sharedWords('TORONTO EYE CARE', 'TORONTO PARKING')).toEqual([]);
  });

  it('keeps an automatic category only when the shops agree', () => {
    const plan = (rules: Parameters<typeof planJoin>[3]) => planJoin(ikea, names, [], rules);
    const ny = rule('IKEA NORTH YORK', 'home');
    expect(plan([ny]).rule?.categoryId).toBe('home');
    expect(plan([ny, rule('IKEA TORONTO DOWNTOWN', 'home')]).rule?.categoryId).toBe('home');
    expect(plan([ny, rule('IKEA TORONTO DOWNTOWN', 'food')])).toMatchObject({
      rule: undefined,
      rulesDiffer: true,
    });
    expect(plan([rule('H MART', 'food')])).toMatchObject({ rule: undefined, rulesDiffer: false });
  });

  it('refuses words that are joined already', () => {
    expect(planJoin({ words: 'IKEA', name: 'HOME' }, names, [ikea], []).taken).toBe(true);
    const back = planJoin({ words: 'IKEA', name: 'H MART' }, names, [{ words: 'H MART', name: 'IKEA' }], []);
    expect(back.taken).toBe(true);
  });

  it('offers words, but not cities', () => {
    expect(joinableWords(names[0].description, names, [])).toEqual([
      { word: 'IKEA', index: 0, others: 3 },
    ]);
    expect(joinableWords(names[0].description, names, [ikea])[0].others).toBe(0);
  });
});

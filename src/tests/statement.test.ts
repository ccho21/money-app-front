import { importKeys, readStatement } from '@/lib/import/statement';

const BMO = `Following data is valid as of 20261230

Item #,Card #,Transaction Date,Posting Date,Transaction Amount,Description
1,'5191',20261220,20261221,45.10,ESSO TORONTO ON
2,'5191',20261220,20261221,45.10,ESSO TORONTO ON
3,'5191',20261221,20261222,-300.00,TRSF FROM/DE ACCT/CPT 0000-XXXX-000
4,'5191',20261222,20261222,-5.00,ESSO TORONTO ON
`;
const PC = `"Description","Type","Card Holder Name","Date","Time","Amount"
"NO FRILLS, 12","PURCHASE","X","12/20/2026","01:00 PM","-50.25"
"PAYMENT","PAYMENT","X","12/21/2026","01:00 PM","500.00"
"NO FRILLS, 12","RETURN","X","12/22/2026","01:00 PM","10.25"
`;
const CIBC = `2026-12-20,"COSTCO WHOLESALE W5",100.00,,4500********1234
2026-12-21,PAYMENT THANK YOU/PAIEMENT MERCI,,200.00,4500********1234
`;

// 카드사 형식을 흉내 낸 가짜 파일이다. 실제 파일과 다르면 여기부터 고친다.
describe('readStatement', () => {
  it('reads BMO: preamble, purchases, payment and refund', () => {
    const s = readStatement(BMO, 'statement.csv');
    expect(s.card).toBe('BMO');
    expect(s.rows.map((r) => [r.date, r.cents, r.isPayment])).toEqual([
      ['2026-12-20', 4510, false],
      ['2026-12-20', 4510, false],
      ['2026-12-21', -30000, true],
      ['2026-12-22', -500, false],
    ]);
  });

  it('reads PC: purchases written as negatives are spending', () => {
    const s = readStatement(PC, 'report.csv');
    expect(s.card).toBe('PC');
    expect(s.rows.map((r) => [r.description, r.cents, r.isPayment])).toEqual([
      ['NO FRILLS, 12', 5025, false],
      ['PAYMENT', -50000, true],
      ['NO FRILLS, 12', -1025, false],
    ]);
  });

  it('reads CIBC: no header, debit and credit columns, card number dropped', () => {
    const s = readStatement(CIBC, 'cibc.csv');
    expect(s.card).toBe('CIBC');
    expect(s.rows.map((r) => [r.cents, r.isPayment])).toEqual([
      [10000, false],
      [-20000, true],
    ]);
    expect(JSON.stringify(s)).not.toContain('4500');
  });

  it('counts lines it cannot read', () => {
    const s = readStatement('2026-02-31,BAD DATE,5.00,\n2026-02-01,GOOD,5.00,\n', 'x.csv');
    expect(s.rows).toHaveLength(1);
    expect(s.skipped).toBe(1);
  });
});

describe('charges from before 2026', () => {
  const row = (date: string) => `${date},TIM HORTONS,2.50,,`;

  it('are left out and counted', () => {
    const s = readStatement(['2025-12-31', '2026-01-01', '2021-09-22'].map(row).join('\n'), 'cibc.csv');
    expect(s.rows.map((r) => r.date)).toEqual(['2026-01-01']);
    expect(s).toMatchObject({ tooOld: 2, skipped: 0 });
  });

  it('do not change how the others are recognized', () => {
    const all = readStatement(['2025-12-31', '2026-01-01', '2026-01-01'].map(row).join('\n'), 'cibc.csv');
    const later = readStatement(['2026-01-01', '2026-01-01'].map(row).join('\n'), 'cibc.csv');
    expect(importKeys('CIBC', all.rows)).toEqual(importKeys('CIBC', later.rows));
  });
});

describe('importKeys', () => {
  it('is stable and tells repeat purchases apart', () => {
    const { rows } = readStatement(BMO, 'bmo.csv');
    const keys = importKeys('BMO', rows);
    expect(new Set(keys).size).toBe(4);
    expect(importKeys('BMO', rows)).toEqual(keys);
    expect(importKeys('CIBC', rows)[0]).not.toBe(keys[0]);
  });
});

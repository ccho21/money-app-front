import { parseCents } from '@/lib/money';
import { parseCsv } from './csv';

/** 이보다 앞선 거래는 저장하지 않는다. 카드사 파일에 몇 해 전 거래까지 들어 있어도 뺀다. */
export const FIRST_DAY = '2026-01-01';

export interface StatementRow {
  date: string; // YYYY-MM-DD
  description: string;
  cents: number; // 지출은 양수, 환불과 납부는 음수
  isPayment: boolean; // 카드 대금 납부
}

export interface Statement {
  card: string; // 추측한 카드 이름. 모르면 빈 문자열
  rows: StatementRow[];
  skipped: number; // 읽지 못한 줄 수
  tooOld: number; // FIRST_DAY보다 앞서서 뺀 거래 수
}

function parseDate(value: string): string | null {
  let m = /^(\d{4})[-/]?(\d{2})[-/]?(\d{2})(?!\d)/.exec(value);
  if (m) return validDate(m[1], m[2], m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value); // MM/DD/YYYY
  return m ? validDate(m[3], m[1], m[2]) : null;
}

function validDate(y: string, m: string, d: string): string | null {
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso)
    ? iso
    : null;
}

function guessCard(fileName: string, header: string[], hasHeader: boolean) {
  const name = fileName.toUpperCase();
  if (name.includes('CIBC')) return 'CIBC';
  if (name.includes('BMO')) return 'BMO';
  if (/(^|[^A-Z])PC([^A-Z]|$)|PCF|PRESIDENT/.test(name)) return 'PC';
  if (header.some((h) => /card ?holder/.test(h))) return 'PC';
  if (header.some((h) => /posting date/.test(h))) return 'BMO';
  return hasHeader ? '' : 'CIBC'; // CIBC 파일에는 제목 줄이 없다
}

const PAYMENT = /PAYMENT|PAIEMENT|TRS?F FROM/i; // BMO는 "TRSF FROM"으로 적는다

export function readStatement(text: string, fileName: string): Statement {
  const table = parseCsv(text);
  const headerAt = table
    .slice(0, 8)
    .findIndex(
      (r) =>
        r.some((c) => /date/i.test(c)) &&
        r.some((c) => /description|merchant/i.test(c))
    );
  const hasHeader = headerAt >= 0;
  const header = hasHeader ? table[headerAt].map((c) => c.toLowerCase()) : [];
  const find = (re: RegExp) => header.findIndex((h) => re.test(h));

  const col = hasHeader
    ? {
        date: find(/transaction date/) >= 0 ? find(/transaction date/) : find(/date/),
        description: find(/description|merchant/),
        amount: find(/amount/),
        type: find(/^type/),
        debit: find(/debit/),
        credit: find(/credit/),
      }
    : { date: 0, description: 1, amount: -1, type: -1, debit: 2, credit: 3 };

  let skipped = 0;
  const raw: { date: string; description: string; cents: number; type: string }[] = [];
  for (const r of table.slice(headerAt + 1)) {
    const date = parseDate(r[col.date] ?? '');
    const description = (r[col.description] ?? '')
      .replace(/\s+/g, ' ')
      .replace(/\d{12,}/g, '') // 혹시 섞여 들어온 카드번호는 버린다
      .trim();

    let cents: number | null = null;
    if (col.amount >= 0) cents = parseCents(r[col.amount]);
    else {
      const debit = parseCents(r[col.debit]);
      const credit = parseCents(r[col.credit]);
      if (debit) cents = Math.abs(debit);
      else if (credit) cents = -Math.abs(credit);
    }

    if (!date || !description || !cents) {
      skipped++;
      continue;
    }
    raw.push({ date, description, cents, type: col.type >= 0 ? (r[col.type] ?? '') : '' });
  }

  const looksLikePayment = (t: { type: string; description: string }) =>
    PAYMENT.test(`${t.type} ${t.description}`);

  // 금액 칸이 하나면 카드사마다 지출의 부호가 다르다. 구매 줄의 다수 부호를 지출로 본다.
  let sign = 1;
  if (col.amount >= 0) {
    const purchases = raw.filter((t) => /PURCHASE/i.test(t.type));
    const basis = purchases.length ? purchases : raw.filter((t) => !looksLikePayment(t));
    if (basis.filter((t) => t.cents < 0).length > basis.length / 2) sign = -1;
  }

  const recent = raw.filter((t) => t.date >= FIRST_DAY);
  return {
    card: guessCard(fileName, header, hasHeader),
    skipped,
    tooOld: raw.length - recent.length,
    rows: recent.map((t) => {
      const cents = t.cents * sign;
      return {
        date: t.date,
        description: t.description,
        cents,
        isPayment: cents < 0 && looksLikePayment(t),
      };
    }),
  };
}

/** 같은 파일을 다시 올려도 같은 값이 나오는 거래 식별자.
 *  같은 날 같은 곳에서 같은 금액을 여러 번 쓴 경우는 순번으로 구분한다. */
export function importKeys(card: string, rows: StatementRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = [card, r.date, r.description, r.cents].join('|');
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}|${n}`;
  });
}

import { cookies } from 'next/headers';
import { z } from 'zod';
import { currentMonth, isMonth, MONTH_COOKIE, monthRange, type Period } from './month';

export type Search = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const isDate = (v: unknown): v is string =>
  typeof v === 'string' && v.startsWith('20') && z.iso.date().safeParse(v).success;

/** 직접 고른 기간. 거꾸로 골랐으면 바로잡고, 한 달 전체를 골랐으면 그 달로 본다. */
function readPeriod(a: unknown, b: unknown): { month?: string; range?: Period } {
  if (!isDate(a) || !isDate(b)) return {};
  const [from, to] = [a, b].sort();
  const month = from.slice(0, 7);
  const whole = monthRange(month);
  return whole.from === from && whole.to === to ? { month } : { range: { from, to } };
}

/** 주소와 쿠키에서 온 값은 믿지 않고, 모양이 맞는 것만 쓴다. */
export async function readScope(searchParams: Search, latest: string | null) {
  const p = await searchParams;
  const seen = (await cookies()).get(MONTH_COOKIE)?.value;
  const [seenFrom, seenTo] = seen?.split('~') ?? [];
  const asked = readPeriod(p.from, p.to);
  const last = isMonth(seen) ? { month: seen } : readPeriod(seenFrom, seenTo);
  const picked = asked.month || asked.range ? asked : isMonth(p.month) ? { month: p.month } : last;
  const range = 'range' in picked ? picked.range : undefined;
  const month = picked.month ?? range?.to.slice(0, 7) ?? latest ?? currentMonth();
  const q = typeof p.q === 'string' ? p.q.trim().slice(0, 60) || undefined : undefined;
  const uuid = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : undefined);
  return {
    month, // 기간을 골랐으면 끝일이 있는 달
    range, // 직접 고른 기간. 달로 볼 때는 없다
    period: range ?? monthRange(month),
    when: (range ? { ...range } : { month }) as Record<string, string>, // 주소에 담을 값
    card: uuid(p.card),
    category: p.category === 'none' ? 'none' : uuid(p.category),
    shop: uuid(p.shop), // 이 거래와 같은 가게만 본다. 주소에는 가게 이름 대신 거래 id를 담는다
    q,
    everyMonth: !!q && p.all === '1', // 검색할 때만 모든 달을 본다
    back: p.back === 'monthly' ? 'monthly' : undefined, // 한 달 살림에서 들어왔으면 그리로 돌아간다
  };
}

export const isUuid = (v: string) => UUID.test(v);

import { currentMonth, isMonth } from './month';

export type Search = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** 주소에서 온 값은 믿지 않고, 모양이 맞는 것만 쓴다. */
export async function readScope(searchParams: Search, latest: string | null) {
  const p = await searchParams;
  const uuid = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : undefined);
  return {
    month: isMonth(p.month) ? p.month : (latest ?? currentMonth()),
    card: uuid(p.card),
    category: p.category === 'none' ? 'none' : uuid(p.category),
    q: typeof p.q === 'string' ? p.q.trim().slice(0, 60) || undefined : undefined,
  };
}

export const isUuid = (v: string) => UUID.test(v);

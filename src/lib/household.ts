import { everyTwoWeeks } from './month';

/** 한 달 살림: 번 돈에서 카드로 쓴 돈과 카드 밖 지출을 뺀다. */
export function household(items: { type: 'income' | 'expense'; cents: number }[], card: number) {
  const sum = (type: 'income' | 'expense') =>
    items.reduce((n, i) => n + (i.type === type ? i.cents : 0), 0);
  const income = sum('income');
  const other = sum('expense');
  const spent = card + other;
  return { income, other, spent, left: income - spent };
}

/** 전체에서 차지하는 비율. 나눌 수 없으면 null. */
export const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : null;

interface Entry {
  type: 'income' | 'expense';
  name: string;
  cents: number;
  payday: string | null; // 2주마다 받는 월급의 받은 날
}

/**
 * 앞서 적은 달의 항목 중에서 이 달에 아직 없는 것.
 * 2주마다 받는 월급은 이 달의 월급날마다 하나씩, 마지막에 받은 금액으로 만든다.
 */
export function itemsToCopy(earlier: Entry[], now: Entry[], month: string): Entry[] {
  const same = (a: Entry) => (b: Entry) => a.type === b.type && a.name === b.name;
  const last = (e: Entry) =>
    earlier
      .filter((o) => same(e)(o) && o.payday)
      .sort((a, b) => a.payday!.localeCompare(b.payday!))
      .at(-1);
  return earlier
    .filter((e) => !now.some(same(e)))
    .flatMap((e): Entry[] => {
      const { type, name, cents } = e;
      const paid = last(e);
      if (!paid) return [{ type, name, cents, payday: null }];
      if (paid !== e) return []; // 같은 월급은 마지막에 받은 것 하나로 계산한다
      return everyTwoWeeks(paid.payday!, month).map((payday) => ({ type, name, cents, payday }));
    });
}

/** 2주마다 받는 월급이 한 달에 세 번 들어왔는지 */
export const paidThreeTimes = (items: Entry[]) =>
  items.some(
    (i) =>
      i.payday &&
      items.filter((o) => o.payday && o.type === i.type && o.name === i.name).length > 2
  );

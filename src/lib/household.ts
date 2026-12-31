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

export const ALWAYS = '0000-01'; // 모든 달에 적용되는 줄의 month

/** 저장된 줄 하나 */
export interface ItemRow {
  seriesId: string; // 같은 항목의 줄은 같은 값
  month: string;
  everyMonth: boolean; // month부터 계속 적용. 아니면 month에만 적용
  type: 'income' | 'expense';
  name: string;
  cents: number; // 0이면 그때는 없는 항목
  payday: string | null; // 2주마다 받는 월급의 월급날 하루
}

/** 어느 달까지 바꿀지: 모든 달, 보고 있는 달부터, 보고 있는 달만(2주마다 받는 월급은 그날만) */
export type Reach = 'all' | 'from' | 'only';

/** 월급날마다 한 줄씩. 매달 한 번이면 날짜 없이 한 줄 */
const slots = (payday: string | null, month: string): (string | null)[] =>
  payday ? everyTwoWeeks(payday, month) : [null];

/** 저장된 줄로 이 달에 나올 항목을 만든다. 큰 금액부터, 같은 월급은 모아서 날짜순으로 둔다. */
export function itemsFor(rows: ItemRow[], month: string) {
  return [...Map.groupBy(rows, (r) => r.seriesId).values()]
    .map((series) => {
      const rule = series
        .filter((r) => r.everyMonth && r.month <= month)
        .sort((a, b) => a.month.localeCompare(b.month))
        .at(-1);
      const only = series.filter((r) => !r.everyMonth && r.month === month);
      const days = rule ? slots(rule.payday, month) : [];
      return [
        ...days.map((payday) => only.find((o) => o.payday === payday) ?? { ...rule!, payday }),
        ...only.filter((o) => !days.includes(o.payday)),
      ]
        .filter((r) => r.cents > 0)
        .map(({ seriesId, type, name, cents, payday, everyMonth }) => ({
          seriesId,
          type,
          name,
          cents,
          payday,
          only: !everyMonth, // 이 달에만 적용된 줄
        }));
    })
    .filter((lines) => lines.length > 0)
    .sort(
      (a, b) =>
        Math.max(...b.map((i) => i.cents)) - Math.max(...a.map((i) => i.cents)) ||
        a[0].name.localeCompare(b[0].name)
    )
    .flat();
}
export type Item = ReturnType<typeof itemsFor>[number];

/**
 * 항목 하나를 고친 뒤에 저장할 줄들. cents가 0이면 지운다.
 * rows는 그 항목의 지금 줄들, day는 "그날만" 고칠 때 고른 월급날.
 */
export function changeItem(
  rows: ItemRow[],
  next: Omit<ItemRow, 'month' | 'everyMonth'>,
  { reach, month, day }: { reach: Reach; month: string; day: string | null }
): ItemRow[] {
  const gone = next.cents === 0;
  const isRule = (r: ItemRow) => r.everyMonth && r.month <= month;

  if (reach === 'only') {
    const rest = rows.filter((r) => r.everyMonth || r.month !== month || r.payday !== day);
    if (gone && !rest.some(isRule)) return rest;
    return [...rest, { ...next, payday: day, month, everyMonth: false }];
  }
  // 다른 달에만 따로 적은 금액은 남긴다. 월급날이 달라져서 맞지 않게 된 것은 뺀다.
  const kept = (r: ItemRow) =>
    !r.everyMonth && r.month !== month && slots(next.payday, r.month).includes(r.payday);
  if (reach === 'all') {
    if (gone) return [];
    return [
      ...rows.filter(kept).map((r) => ({ ...r, name: next.name })),
      { ...next, month: ALWAYS, everyMonth: true },
    ];
  }
  const past = rows.filter((r) => r.month < month);
  if (gone) {
    return past.some(isRule) ? [...past, { ...next, month, everyMonth: true }] : past;
  }
  const later = rows.filter((r) => r.month > month && kept(r)).map((r) => ({ ...r, name: next.name }));
  return [...past, { ...next, month, everyMonth: true }, ...later];
}

/** 2주마다 받는 월급이 한 달에 세 번 들어왔는지 */
export const paidThreeTimes = (items: Item[]) =>
  items.some((i) => i.payday && items.filter((o) => o.seriesId === i.seriesId).length > 2);

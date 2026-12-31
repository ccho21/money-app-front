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

import { dayNumber } from './month';

export const CYCLE = 24; // 다달이 내는 구독료는 28일보다 빨리 다시 나오지 않는다
const SOON = 3;
const HABIT = 5; // 이만큼 여러 날 되풀이했으면 커피처럼 늘 사는 것으로 본다

interface Charge {
  id: string;
  date: string;
  merchantKey: string;
  cents: number;
  card: string;
  categoryKey: string | null;
  repeat: string | null; // 이미 답한 거래면 그 답
}

/**
 * 같은 가게에서 같은 금액을 두 번 낸 것 중에서 물어볼 만한 거래(charge)와 그 앞의 거래(earlier).
 * 지우지 않고 묻기만 한다. 늘 사는 것과 "정상"이라고 답한 가게의 같은 금액은,
 * 같은 날 같은 카드로 또 냈을 때만 묻는다.
 */
export function findRepeats<T extends Charge>(charges: T[]) {
  return [...Map.groupBy(charges, (c) => `${c.cents} ${c.merchantKey}`).values()]
    .flatMap((group) => {
      const sorted = group.toSorted(
        (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
      );
      const days = [...new Set(sorted.map((c) => dayNumber(c.date)))];
      const close = days.filter((d) => days.some((o) => o !== d && Math.abs(o - d) <= SOON));
      const usual = close.length >= HABIT || sorted.some((c) => c.repeat === 'normal');

      return sorted.flatMap((charge, i) => {
        if (charge.repeat) return [];
        const before = sorted.slice(0, i);
        const twin = before.findLast((c) => c.date === charge.date && c.card === charge.card);
        const earlier = twin ?? before.at(-1);
        if (!earlier || (usual && !twin)) return [];
        const gap = dayNumber(charge.date) - dayNumber(earlier.date);
        const subscription = charge.categoryKey === 'subscriptions';
        if (gap > (subscription ? CYCLE : SOON)) return [];
        return [{ charge, earlier, reason: reasonFor(gap, earlier.card === charge.card) }];
      });
    })
    .sort((a, b) => b.charge.date.localeCompare(a.charge.date));
}

const reasonFor = (gap: number, sameCard: boolean) =>
  `${gap === 0 ? '같은 날' : `${gap}일 사이에`} ${sameCard ? '같은' : '다른'} 카드로 두 번`;

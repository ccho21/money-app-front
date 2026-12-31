import { monthRange, shiftMonth } from './month';

interface CardSpan {
  name: string;
  first: string | null; // 저장된 첫 거래 날짜
  last: string | null; // 저장된 마지막 거래 날짜
}

const daysIn = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/**
 * 지난달과 공평하게 비교할 기간을 정한다.
 * - through: 이 달 거래가 아직 다 들어오지 않았으면 지난달도 이 날짜까지만 본다.
 * - partial: 지난달 거래가 처음부터 있지 않은 카드. 하나라도 있으면 비교하지 않는다.
 */
export function comparison(month: string, cards: CardSpan[]) {
  const previous = shiftMonth(month, -1);
  const { from } = monthRange(previous);
  const { before } = monthRange(month);
  const last = cards.map((c) => c.last ?? '').sort().at(-1) ?? '';
  const day = Number(last.slice(8));
  const ongoing =
    last.slice(0, 7) === month && day < daysIn(month) && day < daysIn(previous);
  return {
    through: ongoing ? `${previous}-${last.slice(8)}` : undefined,
    partial: cards.flatMap(({ name, first }) =>
      first && first > from && first < before ? [{ name, first }] : []
    ),
  };
}

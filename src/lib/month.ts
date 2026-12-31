export const MONTH_COOKIE = 'month'; // 마지막으로 보던 달("2026-12")이나 기간("2026-11-15~2026-12-14")

/** 시작일과 끝일. 두 날짜를 모두 포함한다. */
export interface Period {
  from: string;
  to: string;
}

/** 달은 항상 "YYYY-MM" 문자열로 다룬다. */
export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const n = y * 12 + (m - 1) + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
}

export function daysIn(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthRange(month: string): Period {
  return { from: `${month}-01`, to: `${month}-${daysIn(month)}` };
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}년 ${m}월`;
}

/** 날짜 사이의 일수를 셀 때 쓰는 번호 */
export const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** 2주마다 돌아오는 날짜 중에서 이 달에 있는 것. date는 그중 아무 날이나 된다. */
export function everyTwoWeeks(date: string, month: string): string[] {
  const ahead = (dayNumber(date) - dayNumber(`${month}-01`)) % 14;
  const found: string[] = [];
  for (let day = 1 + ((ahead + 14) % 14); day <= daysIn(month); day += 14) {
    found.push(`${month}-${String(day).padStart(2, '0')}`);
  }
  return found;
}

/** "2026-12-05" → "12/5" */
export const shortDate = (date: string) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

/** "2026년 11/15 ~ 12/14". 해가 바뀌면 끝일에도 연도를 붙인다. */
export function periodLabel({ from, to }: Period): string {
  const year = (date: string) => `${date.slice(0, 4)}년 `;
  const start = year(from) + shortDate(from);
  if (from === to) return start;
  return `${start} ~ ${year(from) === year(to) ? '' : year(to)}${shortDate(to)}`;
}

/** "2026-12-29" → "화". 시간대가 섞이지 않게 UTC로만 계산한다. */
export function weekday(date: string): string {
  return '일월화수목금토'[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

export function currentMonth(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .slice(0, 7);
}

export const MONTH_COOKIE = 'month'; // 마지막으로 보던 달

/** 달은 항상 "YYYY-MM" 문자열로 다룬다. */
export function isMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const n = y * 12 + (m - 1) + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
}

export function monthRange(month: string): { from: string; before: string } {
  return { from: `${month}-01`, before: `${shiftMonth(month, 1)}-01` };
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}년 ${m}월`;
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

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import { spendingByMonth, type Tx } from '@/server/data';

const SHOWN = 4;

/** 이 거래와 같은 가게에서 달마다 쓴 돈. 지점이 달라도 한 가게로 더한다. 비교할 거래가 없으면 보이지 않는다. */
export async function ShopMonths({ tx }: { tx: Pick<Tx, 'id' | 'date' | 'merchantKey'> }) {
  const months = await spendingByMonth(tx.merchantKey);
  const count = months.reduce((n, m) => n + m.count, 0);
  if (count < 2) return null;

  const max = Math.max(1, ...months.map((m) => m.cents));
  const oneYear = months.at(0)?.month.slice(0, 4) === months.at(-1)?.month.slice(0, 4);
  const rows = months.map(({ month, cents, count }) => (
    <li key={month}>
      <Link
        href={`/transactions?month=${month}&shop=${tx.id}`}
        className='flex min-h-11 items-center gap-3 text-sm'
      >
        <span
          className={cn(
            'shrink-0',
            oneYear ? 'w-9' : 'w-18',
            tx.date.startsWith(month) && 'font-semibold'
          )}
        >
          {!oneYear && `${month.slice(2, 4)}년 `}
          {Number(month.slice(5))}월
        </span>
        <span className='bg-muted h-2.5 min-w-8 flex-1 overflow-hidden rounded-full'>
          <span
            className='bg-primary block h-full rounded-full'
            style={{ width: `${Math.max(0, (cents / max) * 100)}%` }}
          />
        </span>
        <span className='min-w-18 text-right font-medium tabular-nums'>{formatCents(cents)}</span>
        <span className='text-muted-foreground w-9 text-right tabular-nums'>{count}건</span>
        <ChevronRight className='text-muted-foreground size-4 shrink-0' aria-hidden />
      </Link>
    </li>
  ));

  return (
    <section className='rounded-lg border px-4 pt-4 pb-2'>
      <h2 className='font-semibold'>이 가게에서 쓴 돈</h2>
      <p className='text-muted-foreground text-sm'>
        {tx.merchantKey} · {count}건 · 모두{' '}
        {formatCents(months.reduce((n, m) => n + m.cents, 0))}
      </p>
      <ul className='mt-1'>{rows.slice(0, SHOWN)}</ul>
      {rows.length > SHOWN && (
        <details>
          <summary className='min-h-11 content-center text-sm underline underline-offset-4'>
            그 전 {rows.length - SHOWN}달 보기
          </summary>
          <ul>{rows.slice(SHOWN)}</ul>
        </details>
      )}
    </section>
  );
}

import Link from 'next/link';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Tx } from '@/server/data';

/** 거래 목록. 누르면 수정 화면으로 간다. */
export function TransactionList({
  items,
  detailed,
}: {
  items: Tx[];
  detailed?: boolean; // 여러 해의 거래가 섞인 목록: 연도와 자동 분류 여부도 보여준다
}) {
  return (
    <>
      <ul>
        {items.map((t) => (
          <li key={t.id} className='border-b'>
            <Link href={`/transactions/${t.id}`} className='flex justify-between gap-3 py-3'>
              <span className='min-w-0'>
                <span className='block'>{t.description}</span>
                <span className='text-muted-foreground block text-sm'>
                  {detailed ? t.date : `${Number(t.date.slice(5, 7))}/${Number(t.date.slice(8))}`}{' '}
                  · {t.card} ·{' '}
                  <span className={cn(!t.excluded && !t.category && 'text-warning')}>
                    {!t.excluded
                      ? (t.category ?? '확인 필요')
                      : t.repeat
                        ? '중복 결제라 합계에서 제외'
                        : '합계에서 제외'}
                  </span>
                  {detailed && !t.reviewed && (t.excluded || t.category) && ' (자동)'}
                </span>
                {t.note && <span className='block text-sm'>메모: {t.note}</span>}
              </span>
              <span
                className={cn('shrink-0 tabular-nums', t.excluded && 'text-muted-foreground')}
              >
                {formatCents(t.cents)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length === 0 && (
        <p className='text-muted-foreground py-8 text-center text-sm'>맞는 거래가 없어요.</p>
      )}
    </>
  );
}

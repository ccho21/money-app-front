import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { RememberMonth } from '@/components/RememberMonth';
import { Button } from '@/components/ui/button';
import { currentMonth, monthLabel, shiftMonth } from '@/lib/month';
import { cn } from '@/lib/utils';

/** 달 이동 + 카드 고르기. 선택은 주소에 담긴다. */
export function ScopeBar({
  path,
  month,
  everyMonth,
  accounts,
  card,
  keep = {},
}: {
  path: string;
  month: string;
  everyMonth?: boolean; // 모든 달에서 찾은 결과를 보는 중
  accounts: { id: string; name: string }[];
  card?: string;
  keep?: Record<string, string | undefined>;
}) {
  const href = (change: { month?: string; card?: string }) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({
      month,
      card,
      all: everyMonth && '1',
      ...keep,
      ...change,
    })) {
      if (v) params.set(k, v);
    }
    return `${path}?${params}`;
  };
  const arrow = 'flex size-11 items-center justify-center rounded-md hover:bg-muted';

  return (
    <div className='space-y-3'>
      <RememberMonth month={month} />
      {everyMonth ? (
        <h1 className='flex h-11 items-center justify-center text-lg font-semibold'>모든 달</h1>
      ) : (
        <div className='flex items-center justify-between'>
          <Link href={href({ month: shiftMonth(month, -1) })} aria-label='이전 달' className={arrow}>
            <ChevronLeft className='size-5' />
          </Link>
          <div className='flex items-center gap-2'>
            <h1 className='text-lg font-semibold'>{monthLabel(month)}</h1>
            {month !== currentMonth() && (
              <Button asChild size='sm' variant='outline'>
                <Link href={href({ month: currentMonth() })}>이번 달</Link>
              </Button>
            )}
          </div>
          <Link href={href({ month: shiftMonth(month, 1) })} aria-label='다음 달' className={arrow}>
            <ChevronRight className='size-5' />
          </Link>
        </div>
      )}
      {accounts.length > 1 && (
        <div className='flex flex-wrap gap-2'>
          {[{ id: '', name: '전체' }, ...accounts].map((a) => (
            <Link
              key={a.id}
              href={href({ card: a.id })}
              aria-current={(card ?? '') === a.id ? 'true' : undefined}
              className={cn(
                'flex h-10 items-center rounded-full border px-4 text-sm',
                (card ?? '') === a.id && 'bg-primary text-primary-foreground border-primary'
              )}
            >
              {a.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

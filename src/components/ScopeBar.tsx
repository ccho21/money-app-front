'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { RememberMonth } from '@/components/RememberMonth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { missing } from '@/lib/compare';
import {
  currentMonth,
  monthLabel,
  monthRange,
  periodLabel,
  shiftMonth,
  type Period,
} from '@/lib/month';
import { cn } from '@/lib/utils';

/** 달 이동, 날짜 고르기, 카드 고르기. 선택은 주소에 담긴다. */
export function ScopeBar({
  path,
  month,
  range,
  everyMonth,
  monthOnly,
  accounts,
  card,
  keep = {},
}: {
  path: string;
  month: string;
  range?: Period; // 직접 고른 기간. 있으면 달 대신 이 기간을 본다
  everyMonth?: boolean; // 모든 달에서 찾은 결과를 보는 중
  monthOnly?: boolean; // 달로만 볼 수 있는 화면
  accounts: { id: string; name: string; first: string | null; last: string | null }[];
  card?: string;
  keep?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const [picking, setPicking] = useState(false);

  const href = (change: { when?: { month: string } | Period; card?: string }) => {
    const params = new URLSearchParams();
    const { when = range ?? { month }, ...others } = change;
    for (const [k, v] of Object.entries({
      ...when,
      card,
      all: everyMonth && '1',
      ...keep,
      ...others,
    })) {
      if (v) params.set(k, v);
    }
    return `${path}?${params}`;
  };
  const arrow = 'flex size-11 items-center justify-center rounded-md hover:bg-muted';
  const { from, to } = range ?? monthRange(month);
  const gap = range && missing(range, card ? accounts.filter((a) => a.id === card) : accounts);

  const title = monthOnly ? (
    <h1 className='text-lg font-semibold'>{monthLabel(month)}</h1>
  ) : (
    <h1>
      <Button
        variant='outline'
        className='px-3 text-lg font-semibold'
        aria-expanded={picking}
        onClick={() => setPicking(!picking)}
      >
        <CalendarDays aria-hidden />
        {range ? periodLabel(range) : monthLabel(month)}
        <span className='sr-only'>, 날짜 고르기</span>
      </Button>
    </h1>
  );

  return (
    <div className='space-y-3'>
      <RememberMonth month={month} range={range} />
      {everyMonth ? (
        <h1 className='flex h-11 items-center justify-center text-lg font-semibold'>모든 달</h1>
      ) : range ? (
        <div className='flex flex-wrap items-center justify-center gap-2'>
          {title}
          <Button asChild size='sm' variant='outline'>
            <Link href={href({ when: { month } })}>월별로 보기</Link>
          </Button>
        </div>
      ) : (
        <div className='flex items-center justify-between'>
          <Link
            href={href({ when: { month: shiftMonth(month, -1) } })}
            aria-label='이전 달'
            className={arrow}
          >
            <ChevronLeft className='size-5' />
          </Link>
          <div className='flex items-center gap-2'>
            {title}
            {month !== currentMonth() && (
              <Button asChild size='sm' variant='outline'>
                <Link href={href({ when: { month: currentMonth() } })}>이번 달</Link>
              </Button>
            )}
          </div>
          <Link
            href={href({ when: { month: shiftMonth(month, 1) } })}
            aria-label='다음 달'
            className={arrow}
          >
            <ChevronRight className='size-5' />
          </Link>
        </div>
      )}
      {picking && !everyMonth && (
        <form
          key={`${from}${to}`}
          className='bg-muted space-y-3 rounded-lg p-4'
          onSubmit={(e) => {
            e.preventDefault();
            const dates = new FormData(e.currentTarget);
            router.push(
              href({ when: { from: String(dates.get('from')), to: String(dates.get('to')) } })
            );
            setPicking(false);
          }}
        >
          <div className='grid grid-cols-2 gap-2'>
            <label className='min-w-0 text-sm'>
              시작일
              <Input
                type='date'
                name='from'
                required
                min='2000-01-01'
                max='2099-12-31'
                defaultValue={from}
                className='bg-background mt-1 appearance-none'
              />
            </label>
            <label className='min-w-0 text-sm'>
              끝일
              <Input
                type='date'
                name='to'
                required
                min='2000-01-01'
                max='2099-12-31'
                defaultValue={to}
                className='bg-background mt-1 appearance-none'
              />
            </label>
          </div>
          <div className='flex gap-2'>
            <Button className='flex-1'>이 기간 보기</Button>
            <Button type='button' variant='outline' onClick={() => setPicking(false)}>
              닫기
            </Button>
          </div>
        </form>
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
      {!everyMonth && !!gap?.partial.length && (
        <p className='text-sm'>
          이 기간의 거래가 다 들어 있지 않아서 실제보다 적을 수 있어요. (
          {gap.partial
            .map((c) => `${c.name}: ${periodLabel({ from: c.first, to: c.first })}부터`)
            .join(', ')}
          )
        </p>
      )}
      {!everyMonth && gap?.through && (
        <p className='text-muted-foreground text-sm'>
          거래는 {periodLabel({ from: gap.through, to: gap.through })}까지 들어 있어요.
        </p>
      )}
    </div>
  );
}

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Change } from '@/components/Change';
import { InstallGuide } from '@/components/InstallGuide';
import { RepeatsLink } from '@/components/RepeatsLink';
import { ScopeBar } from '@/components/ScopeBar';
import { Button } from '@/components/ui/button';
import { comparison, missing } from '@/lib/compare';
import { household } from '@/lib/household';
import { formatCents } from '@/lib/money';
import { monthLabel, monthRange, shiftMonth, shortDate } from '@/lib/month';
import { readScope, type Search } from '@/lib/scope';
import { cn } from '@/lib/utils';
import {
  latestMonth,
  listAccounts,
  listCategories,
  listItems,
  spendingByCategory,
} from '@/server/data';

export default async function HomePage({ searchParams }: { searchParams: Search }) {
  const [latest, accounts] = await Promise.all([latestMonth(), listAccounts()]);
  const { month, range, period, when, card } = await readScope(searchParams, latest);

  if (!latest) {
    return (
      <div className='space-y-4 pt-24 text-center'>
        <h1 className='text-xl font-semibold'>아직 거래가 없어요</h1>
        <p className='text-muted-foreground'>
          카드사에서 받은 CSV 파일을 올리면 카테고리별로 정리해 드려요.
        </p>
        <Button asChild>
          <Link href='/import'>CSV 올리기</Link>
        </Button>
      </div>
    );
  }

  // 직접 고른 기간은 지난달과 길이가 달라서 비교하지 않는다. 한 달 살림도 달로만 본다.
  const previous = shiftMonth(month, -1);
  const lastMonth = monthRange(previous);
  const { through, partial } = comparison(
    month,
    card ? accounts.filter((a) => a.id === card) : accounts
  );
  const [categories, items, now, before, beforeAll] = await Promise.all([
    listCategories(),
    range ? [] : listItems(month),
    spendingByCategory({ period, accountId: card }),
    range
      ? []
      : spendingByCategory({
          period: { ...lastMonth, ...(through && { to: through }) },
          accountId: card,
        }),
    !range && through ? spendingByCategory({ period: lastMonth, accountId: card }) : undefined,
  ]);

  const sum = (rows: { cents: number }[]) => rows.reduce((n, r) => n + r.cents, 0);
  const total = sum(now);
  const { income, spent, left } = household(items, total);
  const beforeTotal = sum(before);
  const change = total - beforeTotal;
  const comparable = now.length > 0 && before.length > 0 && partial.length === 0;
  const previousName = monthLabel(previous).split(' ')[1];
  const lastDay = Number(through?.slice(8));
  const compared = !through
    ? `${previousName} 전체`
    : `${previousName} ${lastDay > 1 ? '1~' : ''}${lastDay}일`;
  const max = Math.max(1, ...now.map((r) => r.cents));
  // 지난달에만 쓴 카테고리도 있어야 줄어든 금액이 어디서 왔는지 보인다.
  const gone = before.filter(
    (b) => b.categoryId && b.cents > 0 && !now.some((r) => r.categoryId === b.categoryId)
  );
  const rows = [...now, ...(comparable ? gone.map((b) => ({ ...b, cents: 0, count: 0 })) : [])]
    .map((r) => {
      const category = categories.find((c) => c.id === r.categoryId);
      return {
        ...r,
        name: category?.name ?? '확인 필요',
        icon: category?.icon ?? 'circleHelp',
        previous: before.find((b) => b.categoryId === r.categoryId)?.cents ?? 0,
      };
    })
    .sort((a, b) => b.cents - a.cents);

  return (
    <div className='space-y-6'>
      <InstallGuide closable />
      <ScopeBar path='/' month={month} range={range} accounts={accounts} card={card} />

      <section>
        <p className='text-4xl font-semibold tabular-nums'>{formatCents(total)}</p>
        {range ? null : comparable ? (
          <div className='bg-muted mt-3 rounded-lg p-4'>
            <p className='text-sm'>
              {compared} {formatCents(beforeTotal)}
              {change === 0 ? '과 비교하면' : '보다'}
            </p>
            <p className='text-2xl font-semibold'>
              {change === 0 ? '똑같이 썼어요' : <Change cents={change} suffix=' 썼어요' />}
            </p>
            <p className='text-muted-foreground text-sm'>
              {[
                beforeTotal > 0 &&
                  change !== 0 &&
                  `${Math.round((Math.abs(change) / beforeTotal) * 100)}% ${change > 0 ? '늘었어요' : '줄었어요'}`,
                beforeAll && `${previousName} 전체는 ${formatCents(sum(beforeAll))}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        ) : (
          <p className='text-muted-foreground mt-1 text-sm'>
            {previousName} 전체 {formatCents(sum(beforeAll ?? before))}
          </p>
        )}
        {!range && now.length > 0 && partial.length > 0 && (
          <p className='mt-1 text-sm'>
            {previousName} 거래가 처음부터 있지 않아서 비교하지 않았어요. (
            {partial.map((c) => `${c.name}: ${shortDate(c.first)}부터`).join(', ')}
            )
          </p>
        )}
      </section>

      {/* 카드 하나만 볼 때는 전체 지출이 아니라서 남은 돈을 보여주지 않는다. */}
      {!card && !range && (
        <Link
          href={`/monthly?month=${month}`}
          className='flex items-center justify-between gap-3 rounded-lg border p-4'
        >
          <span>
            <span className='block font-semibold'>한 달 살림</span>
            {items.length === 0 ? (
              <span className='text-muted-foreground block text-sm'>
                월급과 모기지를 적으면 남은 돈을 볼 수 있어요.
              </span>
            ) : (
              <>
                <span
                  className={cn(
                    'block text-xl font-semibold tabular-nums',
                    income > 0 && left < 0 && 'text-destructive'
                  )}
                >
                  {income === 0
                    ? `모두 ${formatCents(spent)} 썼어요`
                    : left < 0
                      ? `번 돈보다 ${formatCents(-left)} 더 썼어요`
                      : `${formatCents(left)} 남았어요`}
                </span>
                <span className='text-muted-foreground block text-sm'>
                  {income > 0 && `번 돈 ${formatCents(income)} · `}쓴 돈 {formatCents(spent)}
                </span>
                {missing(monthRange(month), accounts).partial.length > 0 && (
                  <span className='block text-sm'>카드 거래가 다 들어 있지 않은 달이에요.</span>
                )}
              </>
            )}
          </span>
          <ChevronRight className='text-muted-foreground size-5 shrink-0' aria-hidden />
        </Link>
      )}

      <RepeatsLink />

      <section>
        <h2 className='mb-1 font-semibold'>카테고리별 지출</h2>
        {comparable && through && (
          <p className='text-muted-foreground text-sm'>카테고리도 {compared}과 비교했어요.</p>
        )}
        {rows.length === 0 && (
          <p className='text-muted-foreground py-6 text-sm'>이 {range ? '기간' : '달'}에는 거래가 없어요.</p>
        )}
        <ul>
          {rows.map((r) => {
            const params = new URLSearchParams({ ...when, category: r.categoryId ?? 'none' });
            if (card) params.set('card', card);
            return (
              <li key={r.categoryId ?? 'none'} className='border-b'>
                <Link href={`/transactions?${params}`} className='block space-y-1.5 py-3'>
                  <span className='flex items-center justify-between gap-3'>
                    <span
                      className={cn(
                        'flex items-center gap-2',
                        !r.categoryId && 'text-warning font-medium'
                      )}
                    >
                      <CategoryIcon name={r.icon} className='size-4 shrink-0' />
                      {r.name}
                    </span>
                    <span className='font-medium tabular-nums'>{formatCents(r.cents)}</span>
                  </span>
                  <span className='bg-muted block h-2.5 overflow-hidden rounded-full'>
                    <span
                      className={cn(
                        'block h-full rounded-full',
                        r.categoryId ? 'bg-primary' : 'bg-warning'
                      )}
                      style={{ width: `${Math.max(0, (r.cents / max) * 100)}%` }}
                    />
                  </span>
                  <span className='flex flex-wrap justify-between gap-x-3 text-sm'>
                    <span className='text-muted-foreground'>
                      {total > 0 && r.cents > 0 && `${Math.round((r.cents / total) * 100)}% · `}
                      {r.count}건
                      {r.categoryId &&
                        r.previous !== 0 &&
                        ` · ${previousName} ${formatCents(r.previous)}`}
                    </span>
                    {comparable && r.categoryId && (
                      <span className='font-medium'>
                        {r.previous === 0 ? (
                          `${previousName}엔 없었어요`
                        ) : r.cents === r.previous ? (
                          '똑같아요'
                        ) : (
                          <Change cents={r.cents - r.previous} />
                        )}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

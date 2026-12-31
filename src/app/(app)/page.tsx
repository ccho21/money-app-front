import Link from 'next/link';
import { CategoryIcon } from '@/components/CategoryIcon';
import { ScopeBar } from '@/components/ScopeBar';
import { Button } from '@/components/ui/button';
import { formatCents } from '@/lib/money';
import { monthLabel, shiftMonth } from '@/lib/month';
import { readScope, type Search } from '@/lib/scope';
import { cn } from '@/lib/utils';
import { latestMonth, listAccounts, listCategories, spendingByCategory } from '@/server/data';

export default async function HomePage({ searchParams }: { searchParams: Search }) {
  const latest = await latestMonth();
  const { month, card } = await readScope(searchParams, latest);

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

  const previous = shiftMonth(month, -1);
  const [accounts, categories, now, before] = await Promise.all([
    listAccounts(),
    listCategories(),
    spendingByCategory({ month, accountId: card }),
    spendingByCategory({ month: previous, accountId: card }),
  ]);

  const sum = (rows: { cents: number }[]) => rows.reduce((n, r) => n + r.cents, 0);
  const total = sum(now);
  const previousName = monthLabel(previous).split(' ')[1];
  const max = Math.max(1, ...now.map((r) => r.cents));
  const rows = now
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
      <ScopeBar path='/' month={month} accounts={accounts} card={card} />

      <section>
        <p className='text-4xl font-semibold tabular-nums'>{formatCents(total)}</p>
        <p className='text-muted-foreground mt-1 text-sm'>
          {previousName} 전체 {formatCents(sum(before))}
        </p>
      </section>

      <section>
        <h2 className='mb-1 font-semibold'>카테고리별 지출</h2>
        {rows.length === 0 && (
          <p className='text-muted-foreground py-6 text-sm'>이 달에는 거래가 없어요.</p>
        )}
        <ul>
          {rows.map((r) => {
            const params = new URLSearchParams({ month, category: r.categoryId ?? 'none' });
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
                  <span className='text-muted-foreground block text-sm'>
                    {total > 0 && r.cents > 0 && `${Math.round((r.cents / total) * 100)}% · `}
                    {r.count}건
                    {r.categoryId && ` · ${previousName} ${formatCents(r.previous)}`}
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

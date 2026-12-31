import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ScopeBar } from '@/components/ScopeBar';
import { TransactionList } from '@/components/TransactionList';
import { Button } from '@/components/ui/button';
import { missing } from '@/lib/compare';
import { household, paidThreeTimes, percent } from '@/lib/household';
import { formatCents } from '@/lib/money';
import { monthRange, periodLabel } from '@/lib/month';
import { readScope, type Search } from '@/lib/scope';
import { cn } from '@/lib/utils';
import {
  latestMonth,
  listAccounts,
  listCategories,
  listItems,
  listTransactions,
} from '@/server/data';
import { Items, ReduciblePicker } from './Items';

// 카드로도 내는 고정비. 같은 것을 두 번 적지 않도록 보여준다.
const FIXED = ['bills', 'subscriptions'];

/** 한 달 살림: 번 돈, 카드로 쓴 돈, 카드 밖 지출을 모아 남은 돈을 본다. */
export default async function MonthlyPage({ searchParams }: { searchParams: Search }) {
  const { month } = await readScope(searchParams, await latestMonth());
  const [accounts, categories, items, transactions] = await Promise.all([
    listAccounts(),
    listCategories(),
    listItems(month),
    listTransactions({ period: monthRange(month) }),
  ]);

  const sum = (rows: { cents: number }[]) => rows.reduce((n, r) => n + r.cents, 0);
  const charges = transactions.filter((t) => !t.excluded);
  const inKeys = categories.filter((c) => FIXED.includes(c.key ?? ''));
  const fixed = charges.filter((t) => inKeys.some((c) => c.id === t.categoryId));
  const card = sum(charges);
  const { income, other, spent, left } = household(items, card);
  const reducible = categories
    .filter((c) => c.reducible)
    .map((c) => ({ ...c, cents: sum(charges.filter((t) => t.categoryId === c.id)) }))
    .sort((a, b) => b.cents - a.cents);
  const reducibleTotal = sum(reducible);
  const { partial } = missing(monthRange(month), accounts);
  const lastDay = charges.map((t) => t.date).sort().at(-1);
  const share = income > 0 && left >= 0 ? percent(left, income) : null;

  return (
    <div className='space-y-8'>
      <div className='space-y-4'>
        <Button asChild variant='ghost' className='-ml-3 mb-1'>
          <Link href={`/?month=${month}`}>
            <ChevronLeft aria-hidden />
            홈으로
          </Link>
        </Button>
        <ScopeBar path='/monthly' month={month} monthOnly accounts={[]} />

        <section>
          <h2 className='font-semibold'>
            {income === 0 ? '쓴 돈 모두' : left < 0 ? '번 돈보다 더 쓴 돈' : '남은 돈'}
          </h2>
          <p
            className={cn(
              'text-4xl font-semibold tabular-nums',
              income > 0 && left < 0 && 'text-destructive'
            )}
          >
            {formatCents(income === 0 ? spent : Math.abs(left))}
          </p>
          <p className='text-muted-foreground mt-1 text-sm'>
            {income === 0
              ? '번 돈을 적으면 남은 돈이 나와요.'
              : share !== null && `번 돈의 ${share}%`}
          </p>
          {paidThreeTimes(items) && (
            <p className='mt-1 text-sm'>
              이 달은 2주마다 받는 월급이 세 번 들어와서, 평소보다 많이 남을 수 있어요.
            </p>
          )}
          <dl className='bg-muted mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 rounded-lg p-4'>
            <dt>번 돈</dt>
            <dd className='text-right tabular-nums'>{formatCents(income)}</dd>
            <dt>카드로 쓴 돈</dt>
            <dd className='text-right tabular-nums'>{formatCents(-card)}</dd>
            <dt>카드 밖 지출</dt>
            <dd className='text-right tabular-nums'>{formatCents(-other)}</dd>
          </dl>
          <p className='text-muted-foreground mt-2 text-sm'>
            {lastDay
              ? `카드 거래는 ${Number(lastDay.slice(5, 7))}월 ${Number(lastDay.slice(8))}일까지 들어 있어요.`
              : '이 달 카드 거래가 아직 없어요. CSV를 올려야 맞는 금액이 나와요.'}
          </p>
          {partial.length > 0 && (
            <p className='mt-1 text-sm'>
              카드 거래가 다 들어 있지 않은 달이라 실제보다 많이 남아 보일 수 있어요. (
              {partial
                .map((c) => `${c.name}: ${periodLabel({ from: c.first, to: c.first })}부터`)
                .join(', ')}
              )
            </p>
          )}
        </section>
      </div>

      <section className='space-y-2'>
        <Heading title='번 돈' cents={income} />
        <p className='text-muted-foreground text-sm'>
          세금을 떼고 실제로 들어온 금액을 적어주세요. 한 번 적으면 모든 달에 나와요.
        </p>
        <Items
          key={month}
          month={month}
          type='income'
          items={items.filter((i) => i.type === 'income')}
          example='예: 월급'
        />
      </section>

      <section className='space-y-2'>
        <Heading title='카드 밖 지출' cents={other} />
        <p className='text-muted-foreground text-sm'>
          모기지, 공과금처럼 통장에서 나간 돈만 적어주세요. 카드로 낸 것은 이미 들어 있어요.
        </p>
        {fixed.length > 0 && (
          <details>
            <summary className='flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4'>
              카드로 이미 낸 {inKeys.map((c) => c.name).join(', ')} {fixed.length}건 보기
            </summary>
            <TransactionList items={fixed} />
          </details>
        )}
        <Items
          key={month}
          month={month}
          type='expense'
          items={items.filter((i) => i.type === 'expense')}
          example='예: 모기지'
        />
      </section>

      <section id='reducible' className='scroll-mt-4 space-y-2'>
        <Heading title='줄일 수 있는 지출' cents={reducibleTotal} />
        <p className='text-muted-foreground text-sm'>
          {percent(reducibleTotal, spent) !== null &&
            `쓴 돈의 ${percent(reducibleTotal, spent)}%예요. `}
          꼭 필요했는지 한 번 더 볼 만한 카테고리를 모았어요.
        </p>
        <ul>
          {reducible.map((c) => (
            <li key={c.id} className='border-b'>
              <Link
                href={`/transactions?month=${month}&category=${c.id}&back=monthly`}
                className='flex items-center gap-2 py-3'
              >
                {c.name}
                <span className='ml-auto tabular-nums'>{formatCents(c.cents)}</span>
                <ChevronRight className='text-muted-foreground size-4 shrink-0' aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <details>
          <summary className='flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4'>
            카테고리 고르기
          </summary>
          <ReduciblePicker categories={categories} />
        </details>
      </section>
    </div>
  );
}

function Heading({ title, cents }: { title: string; cents: number }) {
  return (
    <div className='flex items-baseline justify-between gap-3'>
      <h2 className='text-lg font-semibold'>{title}</h2>
      <p className='text-lg font-semibold tabular-nums'>{formatCents(cents)}</p>
    </div>
  );
}

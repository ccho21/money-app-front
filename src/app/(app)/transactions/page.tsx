import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { BackButton } from '@/components/BackButton';
import { ScopeBar } from '@/components/ScopeBar';
import { TransactionList } from '@/components/TransactionList';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCents } from '@/lib/money';
import { monthLabel, periodLabel } from '@/lib/month';
import { readScope, type Search } from '@/lib/scope';
import {
  getTransaction,
  latestMonth,
  listAccounts,
  listCategories,
  listTransactions,
} from '@/server/data';

export default async function TransactionsPage({ searchParams }: { searchParams: Search }) {
  const { month, range, period, when, card, category, shop, q, everyMonth, back } = await readScope(
    searchParams,
    await latestMonth()
  );
  const merchantKey = shop && (await getTransaction(shop))?.merchantKey;
  const [accounts, categories, items] = await Promise.all([
    listAccounts(),
    listCategories(),
    listTransactions({
      period: everyMonth ? undefined : period,
      accountId: card,
      categoryId: category,
      merchantKey,
      q,
    }),
  ]);
  const total = items.reduce((n, t) => n + (t.excluded ? 0 : t.cents), 0);
  const categoryName =
    category === 'none' ? '확인 필요' : categories.find((c) => c.id === category)?.name;
  const title = [merchantKey, categoryName].filter(Boolean).join(' · ');
  // 검색 결과를 이 달(기간)에서만 볼지, 모든 달에서 볼지 바꾸는 주소
  const otherRange = new URLSearchParams({
    ...when,
    ...(card && { card }),
    ...(category && { category }),
    ...(shop && { shop }),
    ...(q && { q }),
    ...(!everyMonth && { all: '1' }),
    ...(back && { back }),
  });

  return (
    <div className='space-y-4'>
      {merchantKey ? (
        <BackButton fallback={`/transactions/${shop}`} />
      ) : (
        // 홈이나 한 달 살림에서 카테고리를 눌러 들어온 화면. 보던 날짜와 카드 그대로 돌아간다.
        (category || back) && (
          <Button asChild variant='ghost' className='-ml-3 mb-1'>
            <Link
              href={
                back
                  ? `/monthly?month=${month}#reducible`
                  : `/?${new URLSearchParams({ ...when, ...(card && { card }) })}`
              }
            >
              <ChevronLeft aria-hidden />
              {back ? '한 달 살림으로' : '홈으로'}
            </Link>
          </Button>
        )
      )}
      <ScopeBar
        path='/transactions'
        month={month}
        range={range}
        everyMonth={everyMonth}
        accounts={accounts}
        card={card}
        keep={{ category, shop, q, back }}
      />

      {title && (
        <section>
          <h2 className='font-semibold'>{title}</h2>
          <p className='text-4xl font-semibold tabular-nums'>{formatCents(total)}</p>
          <p className='text-muted-foreground mt-1 text-sm'>
            {q && `‘${q}’ 검색 결과 `}
            {items.length}건
          </p>
        </section>
      )}

      <form className='flex flex-wrap gap-2'>
        {Object.entries(when).map(([name, value]) => (
          <input key={name} type='hidden' name={name} value={value} />
        ))}
        {everyMonth && <input type='hidden' name='all' value='1' />}
        {card && <input type='hidden' name='card' value={card} />}
        {back && <input type='hidden' name='back' value={back} />}
        {shop && <input type='hidden' name='shop' value={shop} />}
        <Input
          key={q}
          name='q'
          type='search'
          defaultValue={q}
          placeholder={`${everyMonth ? '모든 달' : range ? '이 기간' : '이 달'}에서 가게 이름, 금액, 메모`}
          aria-label='거래 검색'
          className='basis-full'
        />
        <select
          key={category}
          name='category'
          defaultValue={category ?? ''}
          aria-label='카테고리'
          className='border-input bg-background h-11 min-w-0 flex-1 rounded-md border px-2 text-sm'
        >
          <option value=''>모든 카테고리</option>
          <option value='none'>확인 필요</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button className='bg-secondary h-11 shrink-0 rounded-md px-4 text-sm'>찾기</button>
      </form>

      {!title && (
        <p className='text-muted-foreground text-sm'>
          {items.length}건 · 합계 {formatCents(total)}
        </p>
      )}
      {q && (
        <Button asChild variant='outline' className='w-full'>
          <Link href={`/transactions?${otherRange}`}>
            {everyMonth ? `${range ? periodLabel(range) : monthLabel(month)}에서만 찾기` : '모든 달에서 찾기'}
          </Link>
        </Button>
      )}

      <TransactionList items={items} detailed={everyMonth} />
    </div>
  );
}

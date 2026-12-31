import Link from 'next/link';
import { ScopeBar } from '@/components/ScopeBar';
import { Input } from '@/components/ui/input';
import { formatCents } from '@/lib/money';
import { readScope, type Search } from '@/lib/scope';
import { cn } from '@/lib/utils';
import { latestMonth, listAccounts, listCategories, listTransactions } from '@/server/data';

export default async function TransactionsPage({ searchParams }: { searchParams: Search }) {
  const { month, card, category, q } = await readScope(searchParams, await latestMonth());
  const [accounts, categories, items] = await Promise.all([
    listAccounts(),
    listCategories(),
    listTransactions({ month, accountId: card, categoryId: category, q }),
  ]);
  const total = items.reduce((n, t) => n + (t.excluded ? 0 : t.cents), 0);

  return (
    <div className='space-y-4'>
      <ScopeBar
        path='/transactions'
        month={month}
        accounts={accounts}
        card={card}
        keep={{ category, q }}
      />

      <form className='flex gap-2'>
        <input type='hidden' name='month' value={month} />
        {card && <input type='hidden' name='card' value={card} />}
        <Input
          key={q}
          name='q'
          type='search'
          defaultValue={q}
          placeholder='이 달에서 가맹점 검색'
          aria-label='가맹점 검색'
        />
        <select
          key={category}
          name='category'
          defaultValue={category ?? ''}
          aria-label='카테고리'
          className='border-input bg-background h-11 w-32 shrink-0 rounded-md border px-2 text-sm'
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

      <p className='text-muted-foreground text-sm'>
        {items.length}건 · 합계 {formatCents(total)}
      </p>

      <ul>
        {items.map((t) => (
          <li key={t.id} className='border-b'>
            <Link href={`/transactions/${t.id}`} className='flex justify-between gap-3 py-3'>
              <span className='min-w-0'>
                <span className='block'>{t.description}</span>
                <span className='text-muted-foreground block text-sm'>
                  {Number(t.date.slice(5, 7))}/{Number(t.date.slice(8))} · {t.card} ·{' '}
                  <span className={cn(!t.excluded && !t.category && 'text-warning')}>
                    {t.excluded ? '합계에서 제외' : (t.category ?? '확인 필요')}
                  </span>
                </span>
              </span>
              <span
                className={cn(
                  'shrink-0 tabular-nums',
                  t.excluded && 'text-muted-foreground'
                )}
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
    </div>
  );
}

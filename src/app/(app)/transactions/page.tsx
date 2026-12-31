import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ScopeBar } from '@/components/ScopeBar';
import { TransactionList } from '@/components/TransactionList';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCents } from '@/lib/money';
import { readScope, type Search } from '@/lib/scope';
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
      {/* 홈에서 카테고리를 눌러 들어온 화면. 보던 달과 카드 그대로 돌아간다. */}
      {category && (
        <Button asChild variant='ghost' className='-ml-3 mb-1'>
          <Link href={`/?${new URLSearchParams({ month, ...(card && { card }) })}`}>
            <ChevronLeft aria-hidden />
            홈으로
          </Link>
        </Button>
      )}
      <ScopeBar
        path='/transactions'
        month={month}
        accounts={accounts}
        card={card}
        keep={{ category, q }}
      />

      <form className='flex flex-wrap gap-2'>
        <input type='hidden' name='month' value={month} />
        {card && <input type='hidden' name='card' value={card} />}
        <Input
          key={q}
          name='q'
          type='search'
          defaultValue={q}
          placeholder='이 달에서 가게 이름이나 금액'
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

      <p className='text-muted-foreground text-sm'>
        {items.length}건 · 합계 {formatCents(total)}
      </p>

      <TransactionList items={items} />
    </div>
  );
}

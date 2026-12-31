import Link from 'next/link';
import { RepeatsLink } from '@/components/RepeatsLink';
import { TransactionList } from '@/components/TransactionList';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Search } from '@/lib/scope';
import { cn } from '@/lib/utils';
import {
  countDecided,
  countToReview,
  countUnknown,
  listCategories,
  listDecided,
  listToReview,
  listUnknown,
  listWaiting,
} from '@/server/data';
import { ReviewQueue } from './ReviewQueue';

const PAGE = 100;
const VIEWS = ['queue', 'list', 'unknown', 'decided'] as const; // list는 확인할 거래를 한꺼번에 보는 목록

export default async function ReviewPage({ searchParams }: { searchParams: Search }) {
  const p = await searchParams;
  const view = VIEWS.find((v) => v === p.view) ?? 'queue';
  const q = typeof p.q === 'string' ? p.q.trim().slice(0, 60) || undefined : undefined;
  const show = Math.min(Math.max(Number(p.show) || PAGE, PAGE), 5000);
  const [toReview, unknown, decided] = await Promise.all([
    countToReview(),
    countUnknown(),
    countDecided(),
  ]);
  const waiting = toReview - unknown;
  const tab = view === 'list' ? 'queue' : view;

  const tabs = [
    { view: 'queue', href: '/review', label: '확인할 거래' },
    { view: 'unknown', href: '/review?view=unknown', label: `모르는 거래 ${unknown}` },
    { view: 'decided', href: '/review?view=decided', label: `정한 거래 ${decided}` },
  ];

  return (
    <div className='space-y-4'>
      <nav aria-label='확인 목록' className='bg-muted grid grid-cols-3 gap-1 rounded-lg p-1'>
        {tabs.map((t) => (
          <Link
            key={t.view}
            href={t.href}
            aria-current={tab === t.view ? 'page' : undefined}
            className={cn(
              'text-muted-foreground flex h-10 items-center justify-center rounded-md text-sm whitespace-nowrap',
              tab === t.view && 'bg-background text-foreground font-medium shadow-xs'
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <RepeatsLink />
      {view === 'queue' && (
        <ReviewQueue
          items={await listToReview()}
          total={waiting}
          categories={await listCategories()}
        />
      )}
      {view === 'list' && (
        <>
          <div className='flex items-center justify-between gap-3'>
            <h1 className='font-semibold'>확인할 거래 모두 {waiting}건</h1>
            <Button asChild size='sm' variant='outline'>
              <Link href='/review'>하나씩 정하기</Link>
            </Button>
          </div>
          {waiting > 0 && <SearchForm view='list' label='확인할 거래 검색' q={q} />}
          <TransactionList items={await listWaiting(q)} detailed />
        </>
      )}
      {view === 'unknown' && (
        <>
          <p className='text-muted-foreground text-sm'>
            무슨 거래인지 알게 되면 눌러서 카테고리를 정해주세요. 합계에는 들어 있어요.
          </p>
          {unknown > 0 && <SearchForm view='unknown' label='모르는 거래 검색' q={q} />}
          <TransactionList items={await listUnknown(q)} detailed />
        </>
      )}
      {view === 'decided' && <Decided q={q} show={show} />}
    </div>
  );
}

function SearchForm({ view, label, q }: { view: string; label: string; q?: string }) {
  return (
    <form className='flex gap-2'>
      <input type='hidden' name='view' value={view} />
      <Input
        key={q}
        name='q'
        type='search'
        defaultValue={q}
        placeholder='가게 이름, 금액, 메모'
        aria-label={label}
      />
      <Button variant='secondary'>찾기</Button>
    </form>
  );
}

async function Decided({ q, show }: { q?: string; show: number }) {
  const items = await listDecided({ q, limit: show + 1 });
  const more = new URLSearchParams({ view: 'decided', show: String(show + PAGE), ...(q && { q }) });
  return (
    <>
      <SearchForm view='decided' label='정한 거래 검색' q={q} />
      <Link
        href='/review/repeats'
        className='flex min-h-11 items-center text-sm underline underline-offset-4'
      >
        중복 결제로 물어본 거래 보기
      </Link>
      <p className='text-muted-foreground text-sm'>
        눌러서 다시 고칠 수 있어요. (자동)은 직접 만든 자동 분류로 정해진 거래예요.
      </p>
      <TransactionList items={items.slice(0, show)} detailed />
      {items.length > show && (
        <Button asChild variant='outline' className='w-full'>
          <Link href={`/review?${more}`} scroll={false}>
            더 보기
          </Link>
        </Button>
      )}
    </>
  );
}

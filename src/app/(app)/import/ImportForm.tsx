'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { forgetMonth } from '@/components/RememberMonth';
import { Button } from '@/components/ui/button';
import { FIRST_DAY, readStatement, type Statement } from '@/lib/import/statement';
import { formatCents } from '@/lib/money';
import { importStatement } from '@/server/actions';

type Item = Statement & {
  name: string;
  status: 'ready' | 'done' | 'failed';
  message?: string;
};

const BEFORE = `${FIRST_DAY.slice(0, 4)}년 이전`;

export function ImportForm({ cards }: { cards: string[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [toReview, setToReview] = useState<number | null>(null);
  const [pending, start] = useTransition();

  // 파일은 이 화면에서만 읽는다. 카드번호가 든 원본은 서버로 보내지 않는다.
  const choose = async (files: FileList | null) => {
    const next = await Promise.all(
      [...(files ?? [])].map(async (file): Promise<Item> => {
        const statement = readStatement(await file.text(), file.name);
        return statement.rows.length
          ? { ...statement, name: file.name, status: 'ready' }
          : {
              ...statement,
              name: file.name,
              status: 'failed',
              message: statement.tooOld
                ? `${BEFORE} 거래만 들어 있어서 저장할 것이 없어요.`
                : '거래를 찾지 못했어요. 카드사에서 받은 CSV가 맞는지 확인해 주세요.',
            };
      })
    );
    setItems(next);
    setToReview(null);
    if (input.current) input.current.value = '';
  };

  const patch = (index: number, change: Partial<Item>) =>
    setItems((all) => all.map((it, i) => (i === index ? { ...it, ...change } : it)));

  const ready = items.filter((it) => it.status === 'ready');

  const save = () => {
    if (ready.some((it) => !it.card)) {
      toast.error('어느 카드인지 골라주세요.');
      return;
    }
    start(async () => {
      let review = 0;
      for (const [i, it] of items.entries()) {
        if (it.status !== 'ready') continue;
        try {
          const r = await importStatement({ card: it.card, rows: it.rows });
          if (r.ok) {
            forgetMonth();
            review += r.toReview;
            patch(i, {
              status: 'done',
              message: `${r.added}건 저장, 이미 있던 ${r.duplicates}건은 건너뜀`,
            });
          } else patch(i, { message: r.message });
        } catch {
          patch(i, { message: '저장하지 못했어요. 다시 눌러주세요.' });
        }
      }
      setToReview(review);
    });
  };

  return (
    <div className='space-y-5'>
      <div>
        <h1 className='text-lg font-semibold'>CSV 올리기</h1>
        <p className='text-muted-foreground mt-1 text-sm'>
          여러 카드 파일을 한꺼번에 골라도 돼요. 같은 거래는 한 번만 저장해요.
        </p>
      </div>

      <input
        ref={input}
        type='file'
        accept='.csv,text/csv'
        multiple
        hidden
        onChange={(e) => choose(e.target.files)}
      />
      <Button
        variant={ready.length ? 'outline' : 'default'}
        onClick={() => input.current?.click()}
        disabled={pending}
      >
        CSV 파일 고르기
      </Button>

      <ul className='space-y-3'>
        {items.map((it, i) => (
          <FileCard key={`${it.name}-${i}`} item={it} cards={cards} onCard={(card) => patch(i, { card })} />
        ))}
      </ul>

      {ready.length > 0 && (
        <Button onClick={save} disabled={pending} className='w-full'>
          {pending ? '저장 중' : `${ready.reduce((n, it) => n + it.rows.length, 0)}건 저장하기`}
        </Button>
      )}

      {toReview !== null && !pending && items.some((it) => it.status === 'done') && (
        <Button asChild className='w-full'>
          <Link href={toReview ? '/review' : '/'}>
            {toReview ? `확인할 거래 ${toReview}건 보기` : '홈에서 보기'}
          </Link>
        </Button>
      )}
    </div>
  );
}

function FileCard({
  item,
  cards,
  onCard,
}: {
  item: Item;
  cards: string[];
  onCard: (card: string) => void;
}) {
  const sum = (rows: typeof item.rows) => rows.reduce((n, r) => n + r.cents, 0);
  const spending = item.rows.filter((r) => r.cents > 0);
  const payments = item.rows.filter((r) => r.isPayment);
  const refunds = item.rows.filter((r) => r.cents < 0 && !r.isPayment);
  const dates = item.rows.map((r) => r.date).sort();

  return (
    <li className='space-y-3 rounded-lg border p-4'>
      <p className='font-medium'>{item.name}</p>
      {item.rows.length > 0 && (
        <>
          <label className='flex items-center gap-3 text-sm'>
            카드
            <select
              value={item.card}
              disabled={item.status === 'done'}
              onChange={(e) => onCard(e.target.value)}
              className='border-input bg-background h-11 rounded-md border px-3'
            >
              <option value='' disabled>
                골라주세요
              </option>
              {cards.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm tabular-nums'>
            <dt className='text-muted-foreground'>기간</dt>
            <dd>
              {dates[0]} ~ {dates[dates.length - 1]}
            </dd>
            <dt className='text-muted-foreground'>지출</dt>
            <dd>
              {spending.length}건, {formatCents(sum(spending))}
            </dd>
            <dt className='text-muted-foreground'>환불</dt>
            <dd>
              {refunds.length}건, {formatCents(sum(refunds))}
            </dd>
            <dt className='text-muted-foreground'>카드 대금 납부</dt>
            <dd>{payments.length}건, 합계에서 제외</dd>
            {item.tooOld > 0 && (
              <>
                <dt className='text-muted-foreground'>{BEFORE}</dt>
                <dd>{item.tooOld}건, 저장하지 않아요</dd>
              </>
            )}
            {item.skipped > 0 && (
              <>
                <dt className='text-warning'>읽지 못한 줄</dt>
                <dd className='text-warning'>{item.skipped}줄</dd>
              </>
            )}
          </dl>
        </>
      )}
      {item.message && (
        <p role='status' className={item.status === 'done' ? 'text-sm' : 'text-destructive text-sm'}>
          {item.message}
        </p>
      )}
    </li>
  );
}

'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { terminalHint, webSearchUrl } from '@/lib/import/merchant';
import { formatCents } from '@/lib/money';
import { loadClues } from '@/server/actions';
import type { Tx } from '@/server/data';

type Clues = Awaited<ReturnType<typeof loadClues>>;

/** 무슨 거래인지 모를 때 볼 단서. onAside가 있으면 메모와 함께 따로 모아둘 수 있다. */
export function FindOut({ tx, onAside }: { tx: Tx; onAside?: (note: string) => void }) {
  const [open, setOpen] = useState(false);
  const [clues, setClues] = useState<Clues | 'failed'>();
  const [note, setNote] = useState(tx.note ?? '');
  const hint = terminalHint(tx.description);

  const toggle = async () => {
    setOpen(!open);
    if (!open && !Array.isArray(clues)) {
      setClues(undefined);
      setClues(await loadClues(tx.id).catch(() => 'failed' as const));
    }
  };

  const list = (title: string, rows: Tx[], empty: string, byDate: boolean) => (
    <div>
      <h3 className='text-sm font-medium'>{title}</h3>
      {rows.length === 0 && <p className='text-muted-foreground text-sm'>{empty}</p>}
      <ul className='text-sm'>
        {rows.map((t) => (
          <li key={t.id} className='flex justify-between gap-3 py-0.5'>
            <span className='min-w-0'>
              {byDate ? `${t.date} · ${t.category ?? '확인 필요'}` : t.description}
            </span>
            <span className='shrink-0 tabular-nums'>{formatCents(t.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section className='space-y-4'>
      <Button
        variant='outline'
        className='w-full'
        aria-expanded={open}
        onClick={toggle}
      >
        {open ? '단서 닫기' : '모르는 거래예요'}
      </Button>
      {open && (
        <div className='space-y-4 rounded-lg border p-4'>
          {hint && <p className='text-sm'>{hint}</p>}
          <Button asChild variant='secondary' className='w-full'>
            <a href={webSearchUrl(tx.description)} target='_blank' rel='noreferrer'>
              웹에서 가게 이름 찾기
            </a>
          </Button>
          {!clues && <p className='text-muted-foreground text-sm'>단서를 찾고 있어요.</p>}
          {clues === 'failed' && (
            <p className='text-destructive text-sm'>단서를 불러오지 못했어요. 닫았다 다시 열어주세요.</p>
          )}
          {clues && clues !== 'failed' && (
            <>
              {list('같은 날 쓴 다른 곳', clues.sameDay, '그날은 이 거래뿐이에요.', false)}
              {list('같은 가게의 다른 거래', clues.sameShop, '이 가게는 이번이 처음이에요.', true)}
            </>
          )}
          <p className='text-muted-foreground text-sm'>
            카드사 앱에서 같은 날짜와 금액을 눌러 보면 가게 정보가 더 나올 수 있어요. 가족 모두
            모르는 결제라면 카드 뒷면 번호로 카드사에 확인하세요.
          </p>
          {onAside && (
            <form
              className='space-y-2'
              onSubmit={(e) => {
                e.preventDefault();
                onAside(note);
              }}
            >
              <Input
                aria-label='메모'
                placeholder='메모 (예: 남편에게 물어보기)'
                maxLength={100}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button className='w-full'>모르는 거래에 모아두기</Button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

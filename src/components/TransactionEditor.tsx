'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCents, parseCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import { saveTransaction } from '@/server/actions';
import type { Category, Tx } from '@/server/data';

const EXCLUDED = 'excluded';

/** 거래 하나의 카테고리를 고른다. 다른 거래로 넘어갈 때는 key를 바꿔서 새로 시작한다. */
export function TransactionEditor({
  tx,
  categories,
  onSaved,
  secondary,
}: {
  tx: Tx;
  categories: Category[];
  onSaved?: () => void;
  secondary?: React.ReactNode;
}) {
  const [choice, setChoice] = useState(tx.excluded ? EXCLUDED : (tx.categoryId ?? ''));
  const [remember, setRemember] = useState(true);
  const [splitting, setSplitting] = useState(false);
  const [splitAmount, setSplitAmount] = useState('');
  const [splitCategory, setSplitCategory] = useState(categories[0]?.id ?? '');
  const [pending, start] = useTransition();

  const save = () => {
    if (!choice) {
      toast.error('카테고리를 먼저 골라주세요.');
      return;
    }
    const cents = splitting ? parseCents(splitAmount) : null;
    if (splitting && (!cents || cents <= 0 || cents >= tx.cents)) {
      toast.error(`0보다 크고 ${formatCents(tx.cents)}보다 작은 금액을 적어주세요.`);
      return;
    }
    start(async () => {
      try {
        const result = await saveTransaction({
          id: tx.id,
          categoryId: choice === EXCLUDED ? null : choice,
          remember: remember && !splitting && !tx.mixed,
          split: cents ? { cents, categoryId: splitCategory } : undefined,
        });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success(
          cents
            ? '두 항목으로 나눴어요.'
            : result.alsoChanged
              ? `저장했어요. 같은 가맹점 ${result.alsoChanged}건도 바꿨어요.`
              : '저장했어요.'
        );
        onSaved?.();
      } catch {
        toast.error('저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
      }
    });
  };

  return (
    <div className='space-y-5'>
      <div>
        <p className='text-2xl font-semibold'>{tx.description}</p>
        <p className='text-2xl tabular-nums'>{formatCents(tx.cents)}</p>
        <p className='text-muted-foreground mt-1 text-sm'>
          {tx.date} · {tx.card}
          {tx.mixed && ' · 여러 종류를 파는 곳이라 매번 물어봐요'}
        </p>
      </div>

      <div className='flex flex-wrap gap-2' role='group' aria-label='카테고리'>
        {[...categories, { id: EXCLUDED, name: '합계에서 제외' }].map((c) => (
          <button
            key={c.id}
            type='button'
            aria-pressed={choice === c.id}
            onClick={() => setChoice(c.id)}
            className={cn(
              'h-11 rounded-full border px-4 text-sm',
              choice === c.id && 'bg-primary text-primary-foreground border-primary'
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      {splitting ? (
        <div className='bg-muted space-y-3 rounded-lg p-4'>
          <p className='text-sm'>따로 뺄 금액과 카테고리</p>
          <div className='flex gap-2'>
            <Input
              aria-label='뺄 금액'
              inputMode='decimal'
              placeholder='0.00'
              value={splitAmount}
              onChange={(e) => setSplitAmount(e.target.value)}
              className='bg-background w-28 shrink-0'
            />
            <select
              aria-label='뺀 금액의 카테고리'
              value={splitCategory}
              onChange={(e) => setSplitCategory(e.target.value)}
              className='border-input bg-background h-11 min-w-0 flex-1 rounded-md border px-3'
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        !tx.mixed && (
          <label className='flex min-h-11 items-center gap-3 text-sm'>
            <input
              type='checkbox'
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className='accent-primary size-5 shrink-0'
            />
            {tx.merchantKey}, 다음부터 자동으로 이렇게 분류
          </label>
        )
      )}

      <div className='flex flex-wrap gap-2'>
        <Button onClick={save} disabled={pending}>
          {pending ? '저장 중' : '저장'}
        </Button>
        {tx.cents > 0 && (
          <Button variant='outline' onClick={() => setSplitting(!splitting)}>
            {splitting ? '나누기 취소' : '금액 나누기'}
          </Button>
        )}
        {secondary}
      </div>
    </div>
  );
}

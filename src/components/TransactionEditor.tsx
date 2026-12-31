'use client';

import { useState, useTransition } from 'react';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isManualCategory, webSearchUrl } from '@/lib/import/merchant';
import { formatCents, parseCents } from '@/lib/money';
import { weekday } from '@/lib/month';
import { cn } from '@/lib/utils';
import { saveNote, saveTransaction, undoSave, type Undo } from '@/server/actions';
import type { Category, Tx } from '@/server/data';

const EXCLUDED = 'excluded';

/** 메모를 저장하고 결과를 알려준다. */
export async function storeMemo(id: string, note: string, done = '메모를 저장했어요.') {
  const result = await saveNote({ id, note }).catch(() => null);
  if (result?.ok) toast.success(done);
  else {
    toast.error(
      result?.message ?? '메모를 저장하지 못했어요. 인터넷을 확인하거나 앱을 닫았다 다시 열어주세요.'
    );
  }
  return !!result?.ok;
}

/** 거래 하나의 카테고리를 고른다. 다른 거래로 넘어갈 때는 key를 바꿔서 새로 시작한다. */
export function TransactionEditor({
  tx,
  categories,
  sameShop = 0,
  wholeShop = false,
  memo,
  onMemo,
  onSaveMemo,
  onDecide,
  onSaved,
  secondary,
  about,
}: {
  tx: Tx;
  categories: Category[];
  sameShop?: number; // 한 번에 바꿀 수 있는 같은 가게의 다른 거래 수
  wholeShop?: boolean; // 같은 가게를 한 번에 정했던 거래
  memo: string; // 지금 적혀 있는 메모. 저장된 값은 tx.note
  onMemo: (memo: string) => void;
  onSaveMemo: () => void;
  // 있으면 누르는 즉시 정한다. all이면 같은 가게의 다른 거래도 함께 정한다.
  onDecide?: (categoryId: string | null, options: { remember: boolean; all: boolean }) => void;
  onSaved?: () => void;
  secondary?: React.ReactNode;
  about?: React.ReactNode; // 가게 이름과 금액 바로 아래에 보여줄 것
}) {
  const [choice, setChoice] = useState(tx.excluded ? EXCLUDED : (tx.categoryId ?? ''));
  const [remember, setRemember] = useState(true);
  const [whole, setWhole] = useState(wholeShop);
  const [splitting, setSplitting] = useState(false);
  const [splitAmount, setSplitAmount] = useState('');
  const [splitCategory, setSplitCategory] = useState(categories[0]?.id ?? '');
  const [pending, start] = useTransition();
  const isManual = (id: string) => isManualCategory(categories.find((c) => c.id === id)?.key);
  const manual = isManual(choice);
  const instant = onDecide && !splitting;
  const memoChanged = memo.trim() !== (tx.note ?? '');

  const pick = (id: string) => {
    if (!instant) return setChoice(id);
    const shop = !tx.mixed && !isManual(id); // 가게 전체에 적용해도 되는 선택
    onDecide(id === EXCLUDED ? null : id, {
      remember: remember && shop,
      all: whole && shop && sameShop > 0,
    });
  };

  const undo = (before: Undo) =>
    start(async () => {
      const result = await undoSave(before).catch(() => null);
      if (result?.ok) toast.success('되돌렸어요.');
      else toast.error('되돌리지 못했어요. 다시 시도해 주세요.');
    });

  const save = (all = false) => {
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
          remember: remember && !splitting && !tx.mixed && !manual,
          all,
          split: cents ? { cents, categoryId: splitCategory } : undefined,
          note: memoChanged ? memo : undefined,
        });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        const before = result.undo;
        if (cents) toast.success('두 항목으로 나눴어요.');
        else if (result.alsoChanged && before) {
          toast.success(`저장했어요. 같은 가게 ${result.alsoChanged}건도 바꿨어요.`, {
            duration: 10_000,
            action: { label: '되돌리기', onClick: () => undo(before) },
          });
        } else toast.success('저장했어요.');
        onSaved?.();
      } catch {
        toast.error('저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
      }
    });
  };

  const rememberRow = tx.mixed ? (
    <p className='text-muted-foreground flex min-h-11 items-center text-sm'>
      여러 종류를 파는 곳이라 매번 물어봐요.
    </p>
  ) : (
    <label className='flex min-h-11 items-center gap-3 text-sm'>
      <input
        type='checkbox'
        checked={remember}
        onChange={(e) => setRemember(e.target.checked)}
        className='accent-primary size-5 shrink-0'
      />
      이 가게는 다음부터 자동으로 이렇게 분류
    </label>
  );

  const manualName = categories.find((c) => isManualCategory(c.key))?.name;
  const wholeRow =
    sameShop > 0 ? (
      <label className='flex min-h-11 items-center gap-3 text-sm'>
        <input
          type='checkbox'
          checked={whole}
          onChange={(e) => setWhole(e.target.checked)}
          className='accent-primary size-5 shrink-0'
        />
        <span>
          지금까지 있는 같은 가게 {sameShop}건도 모두 이렇게 분류
          {whole && manualName && (
            <span className='text-muted-foreground block'>
              {manualName} 카테고리는 이 거래에만 적용돼요.
            </span>
          )}
        </span>
      </label>
    ) : (
      <p className='text-muted-foreground flex min-h-11 items-center text-sm'>
        같은 가게의 다른 거래는 없어요.
      </p>
    );

  return (
    <div className='space-y-5'>
      <div>
        {/* 거래가 바뀌어도 카테고리 버튼이 움직이지 않도록 이름은 두 줄 자리를 잡아 둔다. */}
        <p className={cn('text-2xl font-semibold', onDecide && 'flex min-h-16 items-end')}>
          {tx.description}
        </p>
        <div className='flex items-end justify-between gap-3'>
          <div className='min-w-0'>
            <p className='text-2xl tabular-nums'>{formatCents(tx.cents)}</p>
            <p className='text-muted-foreground mt-1 text-sm'>
              {tx.date} ({weekday(tx.date)}) · {tx.card}
            </p>
          </div>
          <Button asChild variant='outline'>
            <a href={webSearchUrl(tx.description)} target='_blank' rel='noreferrer'>
              <Search aria-hidden />웹 검색
            </a>
          </Button>
        </div>
      </div>

      {about}

      {/* 가게마다 줄 수가 달라도 카테고리 버튼이 움직이지 않도록 두 줄 자리를 잡아 둔다. */}
      {instant && (
        <div className='min-h-22'>
          {rememberRow}
          {!tx.mixed && wholeRow}
        </div>
      )}

      <div className='flex flex-wrap gap-2' role='group' aria-label='카테고리'>
        {[...categories, { id: EXCLUDED, name: '합계에서 제외' }].map((c) => (
          <button
            key={c.id}
            type='button'
            aria-pressed={choice === c.id}
            onClick={() => pick(c.id)}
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
      ) : instant ? null : manual ? (
        <p className='text-muted-foreground text-sm'>
          이 거래에만 적용돼요. 자동 분류는 하지 않아요.
        </p>
      ) : (
        rememberRow
      )}

      <form
        className='space-y-2'
        onSubmit={(e) => {
          e.preventDefault();
          if (memoChanged) onSaveMemo();
        }}
      >
        <div className='flex gap-2'>
          <Input
            aria-label='메모'
            placeholder='메모 (예: 남편에게 물어보기)'
            maxLength={100}
            value={memo}
            onChange={(e) => onMemo(e.target.value)}
          />
          <Button variant='outline' disabled={!memoChanged}>
            메모 저장
          </Button>
        </div>
        {onDecide && memoChanged && !tx.categoryId && !tx.excluded && (
          <p className='text-muted-foreground text-sm'>
            메모를 저장하면 모르는 거래에 모아둬요. 카테고리를 누르면 메모도 함께 저장돼요.
          </p>
        )}
      </form>

      <div className='flex flex-wrap gap-2'>
        {!instant && (
          <Button onClick={() => save()} disabled={pending}>
            {pending ? '저장 중' : '저장'}
          </Button>
        )}
        {!onDecide && !splitting && choice && !manual && sameShop > 0 && (
          <Button variant='secondary' onClick={() => save(true)} disabled={pending}>
            같은 가게 {sameShop}건도 모두 바꾸기
          </Button>
        )}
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

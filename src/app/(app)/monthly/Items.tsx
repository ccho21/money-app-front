'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAction } from '@/components/useAction';
import type { Item, Reach } from '@/lib/household';
import { formatCents, parseCents } from '@/lib/money';
import { shortDate } from '@/lib/month';
import { cn } from '@/lib/utils';
import { deleteItem, restoreItem, saveItem, setReducible } from '@/server/actions';
import type { Category } from '@/server/data';

type Draft = Pick<Item, 'name' | 'cents' | 'payday'>;

const keyOf = (item: Item) => `${item.seriesId} ${item.payday}`;

/** 번 돈이나 카드 밖 지출의 목록. 누르면 그 자리에서 고친다. */
export function Items({
  month,
  type,
  items,
  example,
}: {
  month: string;
  type: Item['type'];
  items: Item[];
  example: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const { pending, run } = useAction();

  const done = (message: string) => (changed: Parameters<typeof restoreItem>[0]) => {
    setEditing(null);
    toast.success(message, {
      duration: 10_000,
      action: {
        label: '되돌리기',
        onClick: () =>
          run(
            () => restoreItem({ seriesId: changed.seriesId, before: changed.before }),
            () => toast.success('되돌렸어요.')
          ),
      },
    });
  };
  const save = (draft: Draft, reach: Reach, item?: Item, clear?: () => void) =>
    run(
      () =>
        saveItem({ seriesId: item?.seriesId, day: item?.payday, month, type, reach, ...draft }),
      (changed) => {
        clear?.();
        const where = reach === 'all' ? '모든 달에' : reachName(reach, month, item);
        done(`${draft.name}: ${where} 적용했어요.`)(changed);
      }
    );
  const remove = (item: Item, reach: Reach) => {
    const where = reach === 'all' ? '모든 달에서' : reachName(reach, month, item);
    run(
      () => deleteItem({ seriesId: item.seriesId, day: item.payday, month, reach }),
      done(`${item.name}: ${where} 지웠어요.`)
    );
  };

  return (
    <div className='space-y-3'>
      <ul>
        {items.map((item) => (
          <li key={keyOf(item)} className='border-b py-1'>
            {editing === keyOf(item) ? (
              <ItemForm
                item={item}
                month={month}
                type={type}
                example={example}
                pending={pending}
                onSubmit={(draft, reach) => save(draft, reach, item)}
                onCancel={() => setEditing(null)}
                onRemove={(reach) => remove(item, reach)}
              />
            ) : (
              <button
                className='flex min-h-11 w-full items-center justify-between gap-3 text-left'
                onClick={() => setEditing(keyOf(item))}
              >
                <span className='min-w-0'>
                  {item.name}
                  <span className='text-muted-foreground text-sm'>
                    {item.payday && ` · ${shortDate(item.payday)}`}
                    {item.only && ` · ${item.payday ? '이날만' : '이 달만'}`}
                  </span>
                </span>
                <span className='shrink-0 tabular-nums'>{formatCents(item.cents)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <ItemForm
        month={month}
        type={type}
        example={example}
        pending={pending}
        onSubmit={(draft, reach, clear) => save(draft, reach, undefined, clear)}
      />
    </div>
  );
}

/** "모든 달", "12월부터", "12월만". 2주마다 받는 월급은 "12/4만" */
function reachName(reach: Reach, month: string, item?: Item) {
  if (reach === 'all') return '모든 달';
  const name = `${Number(month.slice(5))}월`;
  if (reach === 'from') return `${name}부터`;
  return `${item?.payday ? shortDate(item.payday) : name}만`;
}

const HINTS: Record<Reach, string> = {
  all: '지난달과 앞으로의 달이 모두 바뀌어요.',
  from: '지난달은 그대로 두고, 이 달부터 계속 바뀌어요.',
  only: '나머지는 그대로 있어요.',
};

function ItemForm({
  item,
  month,
  type,
  example,
  pending,
  onSubmit,
  onCancel,
  onRemove,
}: {
  item?: Item; // 없으면 새로 적는다
  month: string;
  type: Item['type'];
  example: string;
  pending: boolean;
  onSubmit: (draft: Draft, reach: Reach, clear: () => void) => void;
  onCancel?: () => void;
  onRemove?: (reach: Reach) => void;
}) {
  // 새로 적으면 모든 달에, 고치면 지난달은 두고 이 달부터 적용하는 것이 기본이다.
  const firstReach = !item ? 'all' : item.only ? 'only' : 'from';
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? (item.cents / 100).toFixed(2) : '');
  const [biweekly, setBiweekly] = useState(!!item?.payday);
  const [payday, setPayday] = useState(item?.payday ?? '');
  const [reach, setReach] = useState<Reach>(firstReach);
  const repeats = type === 'income' && reach !== 'only'; // 월급날은 계속되는 월급에만 있다

  return (
    <form
      className='space-y-2'
      onSubmit={(e) => {
        e.preventDefault();
        const cents = parseCents(amount);
        if (!name.trim() || !cents || cents <= 0) {
          toast.error('이름과 0보다 큰 금액을 적어주세요.');
          return;
        }
        const draft = { name: name.trim(), cents, payday: repeats && biweekly ? payday : null };
        onSubmit(draft, reach, () => {
          setName('');
          setAmount('');
          setBiweekly(false);
          setPayday('');
          setReach(firstReach);
        });
      }}
    >
      <div className='flex gap-2'>
        <Input
          aria-label='이름'
          placeholder={example}
          autoComplete='off'
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          aria-label='금액'
          placeholder='0.00'
          inputMode='decimal'
          autoComplete='off'
          className='w-32 shrink-0 text-right tabular-nums'
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      {/* 새로 적을 때는 무언가 적기 시작하면 보여준다. */}
      {(item || name || amount) && (
        <div>
          <div
            role='group'
            aria-label='적용할 달'
            className='bg-muted grid grid-cols-3 gap-1 rounded-lg p-1'
          >
            {(['all', 'from', 'only'] as const).map((r) => (
              <button
                key={r}
                type='button'
                aria-pressed={reach === r}
                onClick={() => setReach(r)}
                className={cn(
                  'text-muted-foreground h-10 rounded-md text-sm',
                  reach === r && 'bg-background text-foreground font-medium shadow-xs'
                )}
              >
                {reachName(r, month, item)}
              </button>
            ))}
          </div>
          {item && <p className='text-muted-foreground mt-1 text-sm'>{HINTS[reach]}</p>}
        </div>
      )}
      {repeats && (
        <label className='flex min-h-11 items-center gap-3 text-sm'>
          <input
            type='checkbox'
            checked={biweekly}
            onChange={(e) => setBiweekly(e.target.checked)}
            className='accent-primary size-5 shrink-0'
          />
          2주마다 받아요
        </label>
      )}
      {repeats && biweekly && (
        <label className='block pb-1 text-sm'>
          월급날 하루
          <Input
            type='date'
            required
            className='mt-1 appearance-none'
            value={payday}
            onChange={(e) => setPayday(e.target.value)}
          />
          <span className='text-muted-foreground mt-1 block'>
            금액은 한 번 받는 금액이에요. 달마다 월급날을 계산해서 한 줄씩 보여드려요.
          </span>
        </label>
      )}
      {item ? (
        <div className='flex gap-2 pb-2'>
          <Button size='sm' disabled={pending}>
            저장
          </Button>
          <Button type='button' size='sm' variant='outline' onClick={onCancel}>
            취소
          </Button>
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='ml-auto'
            disabled={pending}
            onClick={() => onRemove?.(reach)}
          >
            {reachName(reach, month, item)} 지우기
          </Button>
        </div>
      ) : (
        <Button variant='outline' className='w-full' disabled={pending}>
          추가
        </Button>
      )}
    </form>
  );
}

/** "줄일 수 있는 지출"에 넣을 카테고리를 고른다. 누르면 바로 저장된다. */
export function ReduciblePicker({ categories }: { categories: Category[] }) {
  const { pending, run } = useAction();
  return (
    <div className='flex flex-wrap gap-2 pt-3' role='group' aria-label='줄일 수 있는 카테고리'>
      {categories.map((c) => (
        <Button
          key={c.id}
          variant={c.reducible ? 'default' : 'outline'}
          className='rounded-full font-normal'
          aria-pressed={c.reducible}
          disabled={pending}
          onClick={() => run(() => setReducible({ id: c.id, reducible: !c.reducible }))}
        >
          {c.name}
        </Button>
      ))}
    </div>
  );
}

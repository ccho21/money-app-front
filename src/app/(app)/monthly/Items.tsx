'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAction } from '@/components/useAction';
import { formatCents, parseCents } from '@/lib/money';
import { monthRange, shortDate } from '@/lib/month';
import { copyItems, deleteItem, saveItem, setReducible } from '@/server/actions';
import type { Category, Item } from '@/server/data';

type Draft = Pick<Item, 'name' | 'cents' | 'payday'>;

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
  const save = (
    draft: Draft,
    options: { id?: string; fill?: boolean } = {},
    onDone?: () => void
  ) => run(() => saveItem({ month, type, ...draft, ...options }), onDone);

  const remove = ({ id, name, cents, payday }: Item) =>
    run(
      () => deleteItem(id),
      () => {
        setEditing(null);
        toast.success(`${name} 항목을 지웠어요.`, {
          duration: 10_000,
          action: { label: '되돌리기', onClick: () => save({ name, cents, payday }) },
        });
      }
    );

  return (
    <div className='space-y-3'>
      <ul>
        {items.map((item) => (
          <li key={item.id} className='border-b py-1'>
            {editing === item.id ? (
              <ItemForm
                item={item}
                month={month}
                type={type}
                example={example}
                onSubmit={(draft) => save(draft, { id: item.id }, () => setEditing(null))}
              >
                <div className='flex gap-2 pb-2'>
                  <Button size='sm' disabled={pending}>
                    저장
                  </Button>
                  <Button type='button' size='sm' variant='outline' onClick={() => setEditing(null)}>
                    취소
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    className='ml-auto'
                    disabled={pending}
                    onClick={() => remove(item)}
                  >
                    지우기
                  </Button>
                </div>
              </ItemForm>
            ) : (
              <button
                className='flex min-h-11 w-full items-center justify-between gap-3 text-left'
                onClick={() => setEditing(item.id)}
              >
                <span className='min-w-0'>
                  {item.name}
                  {item.payday && (
                    <span className='text-muted-foreground text-sm'> · {shortDate(item.payday)}</span>
                  )}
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
        onSubmit={(draft, clear) => save(draft, { fill: true }, clear)}
      >
        <Button variant='outline' className='w-full' disabled={pending}>
          추가
        </Button>
      </ItemForm>
    </div>
  );
}

function ItemForm({
  item,
  month,
  type,
  example,
  onSubmit,
  children,
}: {
  item?: Item; // 없으면 새로 적는다
  month: string;
  type: Item['type'];
  example: string;
  onSubmit: (draft: Draft, clear: () => void) => void;
  children: React.ReactNode;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? (item.cents / 100).toFixed(2) : '');
  const [biweekly, setBiweekly] = useState(!!item?.payday);
  const [payday, setPayday] = useState(item?.payday ?? '');
  const { from, to } = monthRange(month);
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
        onSubmit({ name, cents, payday: biweekly ? payday : null }, () => {
          setName('');
          setAmount('');
          setBiweekly(false);
          setPayday('');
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
      {type === 'income' && (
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
      {biweekly && (
        <label className='block pb-1 text-sm'>
          {item ? '받은 날' : '월급날 하루'}
          <Input
            type='date'
            required
            min={item && from}
            max={item && to}
            className='mt-1 appearance-none'
            value={payday}
            onChange={(e) => setPayday(e.target.value)}
          />
          <span className='text-muted-foreground mt-1 block'>
            {item
              ? '이 줄만 바뀌어요. 다음 달로 가져올 때 이 날짜로 월급날을 계산해요.'
              : '금액은 한 번 받는 금액이에요. 이 달의 다른 월급날도 한 줄씩 함께 적어드려요.'}
          </span>
        </label>
      )}
      {children}
    </form>
  );
}

/** 앞서 적은 달의 항목을 한 번에 가져온다. */
export function CopyItems({ month, from, names }: { month: string; from: string; names: string[] }) {
  const { pending, run } = useAction();
  return (
    <div className='bg-muted space-y-2 rounded-lg p-4'>
      <p className='text-sm'>
        {from}에 적은 {names.join(', ')}
      </p>
      <Button
        className='w-full'
        disabled={pending}
        onClick={() =>
          run(
            () => copyItems(month),
            () => toast.success('가져왔어요. 달라진 금액만 고쳐주세요.')
          )
        }
      >
        {names.length}개 그대로 가져오기
      </Button>
    </div>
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

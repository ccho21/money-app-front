'use client';

import { useRouter } from 'next/navigation';
import { Combine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAction } from '@/components/useAction';
import { joinShops, splitShops } from '@/server/actions';

/** 단어가 겹치지 않는 가게(H MART와 HMART)를 직접 골라 합친다. */
export function ShopPicker({
  shops,
  value,
  path,
}: {
  shops: { id: string; name: string; count: number }[];
  value?: string;
  path: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label='합칠 가게'
      value={value ?? ''}
      onChange={(e) => {
        const [address, query] = path.split('?');
        const next = new URLSearchParams(query);
        if (e.target.value) next.set('to', e.target.value);
        else next.delete('to');
        router.replace(`${address}?${next}`, { scroll: false });
      }}
      className='border-input bg-background h-11 w-full min-w-0 rounded-md border px-3'
    >
      <option value=''>가게 고르기</option>
      {shops.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name} ({s.count})
        </option>
      ))}
    </select>
  );
}

export function JoinButton({
  id,
  picked,
  to,
  count,
}: {
  id: string;
  picked: number[];
  to?: string;
  count: number;
}) {
  const router = useRouter();
  const { pending, run } = useAction();

  const join = () =>
    run(
      () => joinShops({ id, picked, to }),
      ({ words, name, count }) => {
        toast.success(`${count}건을 ${name} 하나로 합쳤어요.`, {
          duration: 10_000,
          action: {
            label: '되돌리기',
            onClick: () => run(() => splitShops(words), () => toast.success('되돌렸어요.')),
          },
        });
        if (window.history.length > 1) router.back();
        else router.replace(`/transactions/${id}`);
      }
    );

  return (
    <Button className='w-full' disabled={pending} onClick={join}>
      <Combine aria-hidden />
      {pending ? '합치는 중' : `${count}건을 한 가게로 합치기`}
    </Button>
  );
}

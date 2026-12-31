'use client';

import { useRouter } from 'next/navigation';
import { Combine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAction } from '@/components/useAction';
import { joinShops, splitShops } from '@/server/actions';

/** 합칠 가게를 직접 고른다. 겹치는 단어(shared)가 있으면 함께 켜고, 없으면(H MART와 HMART) 고른 단어를 그대로 둔다. */
export function ShopPicker({
  shops,
  value,
  picked,
  path,
}: {
  shops: { id: string; name: string; count: number; shared: string }[];
  value?: string;
  picked: string;
  path: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label='합칠 가게'
      value={value ?? ''}
      onChange={(e) => {
        const to = e.target.value;
        const shared = (id?: string) => shops.find((s) => s.id === id)?.shared ?? '';
        const byHand = picked === shared(value) ? '' : picked; // 앞서 저절로 켠 단어는 두지 않는다
        const w = shared(to) || byHand;
        router.replace(`${path}?${new URLSearchParams({ ...(w && { w }), ...(to && { to }) })}`, {
          scroll: false,
        });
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

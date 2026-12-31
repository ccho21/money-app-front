'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAction } from '@/components/useAction';
import { createPasskey } from '@/lib/passkey';
import { turnOffLock, turnOnLock } from '@/server/lockActions';

export function LockSwitch({ on }: { on: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();

  const turnOn = async () => {
    const made = await createPasskey();
    return made
      ? turnOnLock(made)
      : { ok: false as const, message: '잠금을 켜지 못했어요. 기기에 Face ID나 지문이 켜져 있는지 봐 주세요.' };
  };

  return (
    <section className='space-y-3'>
      <h2 className='font-semibold'>앱 잠금 {on && <span className='text-primary'>켜짐</span>}</h2>
      <p className='text-muted-foreground text-sm'>
        앱을 떠난 지 5분이 지나면 Face ID나 지문, 폰 비밀번호로 열어요. 지금 쓰는 이 기기에만 적용돼요.
      </p>
      <Button
        variant='outline'
        disabled={pending}
        onClick={() =>
          run(on ? turnOffLock : turnOn, () => {
            toast.success(on ? '잠금을 껐어요.' : '잠금을 켰어요.');
            router.refresh();
          })
        }
      >
        {on ? '잠금 끄기' : '잠금 켜기'}
      </Button>
    </section>
  );
}

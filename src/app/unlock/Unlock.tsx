'use client';

import { useRouter } from 'next/navigation';
import { LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAction } from '@/components/useAction';
import { askPasskey } from '@/lib/passkey';
import { unlock } from '@/server/lockActions';

export function Unlock(props: { id: string; challenge: string; ticket: string; next: string }) {
  const router = useRouter();
  const { pending, run } = useAction();

  const open = () =>
    run(
      async () => {
        const answer = await askPasskey(props.id, props.challenge);
        const result = answer
          ? await unlock({ ticket: props.ticket, ...answer })
          : { ok: false as const, message: '열지 못했어요. 다시 눌러 주세요.' };
        if (!result.ok) router.refresh(); // 새 문제를 받는다.
        return result;
      },
      // 새로 열어야 잠기기 전에 받아 둔 화면이 남지 않는다.
      () => window.location.replace(props.next)
    );

  return (
    <>
      <LockKeyhole className='text-primary size-10' aria-hidden />
      <div className='space-y-2'>
        <h1 className='text-xl font-semibold'>가계부가 잠겨 있어요</h1>
        <p className='text-muted-foreground text-sm'>Face ID나 지문, 폰 비밀번호로 열어요.</p>
      </div>
      <Button size='lg' className='w-full max-w-xs' disabled={pending} onClick={open}>
        잠금 풀기
      </Button>
      <details className='text-muted-foreground max-w-xs text-sm'>
        <summary className='min-h-11 cursor-pointer content-center underline underline-offset-4'>
          열리지 않나요?
        </summary>
        홈 화면에서 이 앱을 지우고 다시 추가한 뒤 Google로 로그인하세요. 저장한 내용은 그대로 있어요.
      </details>
    </>
  );
}

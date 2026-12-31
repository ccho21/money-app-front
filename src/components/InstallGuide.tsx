'use client';

import { useEffect, useState } from 'react';
import { Share, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const CLOSED = 'install-guide-closed';

/** 안드로이드 Chrome이 설치할 수 있을 때 보내는 이벤트. 표준 타입에 없다. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

/**
 * 폰의 브라우저로 열었을 때 홈 화면에 추가하는 방법을 알려준다. 이미 앱으로 열었으면 보이지 않는다.
 * 아이폰은 사이트가 설치 창을 띄울 수 없어서 순서를 적는다.
 */
export function InstallGuide({ closable = false }: { closable?: boolean }) {
  const [iphone, setIphone] = useState(false);
  const [install, setInstall] = useState<InstallEvent | null>(null);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    if (closable && localStorage.getItem(CLOSED)) return;
    if (/iPhone|iPod/.test(navigator.userAgent)) return setIphone(true);

    const ready = (event: Event) => {
      if (!window.matchMedia('(pointer: coarse)').matches) return;
      event.preventDefault();
      setInstall(event as InstallEvent);
    };
    const done = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', ready);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', ready);
      window.removeEventListener('appinstalled', done);
    };
  }, [closable]);

  if (!iphone && !install) return null;

  const close = () => {
    localStorage.setItem(CLOSED, '1');
    setIphone(false);
    setInstall(null);
  };

  return (
    <section aria-label='앱 설치' className='bg-card relative space-y-2 rounded-lg border p-4 text-sm'>
      <h2 className='pr-10 text-base font-semibold'>홈 화면에 앱으로 추가하세요</h2>
      {install ? (
        <>
          <p className='text-muted-foreground'>주소창 없이 앱처럼 열려요.</p>
          <Button
            className='w-full'
            onClick={async () => {
              await install.prompt();
              setInstall(null); // 이 이벤트로는 한 번만 물을 수 있다.
            }}
          >
            설치
          </Button>
        </>
      ) : (
        <>
          <ol className='list-decimal space-y-1 pl-5'>
            <li>
              Safari에서 <Share className='inline size-4 align-text-bottom' aria-hidden />{' '}
              <b>공유</b>를 누르세요. 안 보이면 <b>⋯</b> 안에 있어요.
            </li>
            <li>
              목록을 아래로 내려 <b>홈 화면에 추가</b>를 누르세요.
            </li>
            <li>
              <b>웹 앱으로 열기</b>를 켠 채로 <b>추가</b>를 누르세요.
            </li>
          </ol>
          <p className='text-muted-foreground'>새로 생긴 가계부를 열면 한 번 더 로그인해요.</p>
        </>
      )}
      {closable && (
        <Button
          size='icon'
          variant='ghost'
          aria-label='설치 안내 닫기'
          className='absolute top-1 right-1'
          onClick={close}
        >
          <X aria-hidden />
        </Button>
      )}
    </section>
  );
}

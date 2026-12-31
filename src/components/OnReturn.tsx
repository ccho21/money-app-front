'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { repaint } from '@/components/Repaint';

const A_WHILE = 60_000;

/** 서버가 잠겼다고 하는지. 연결이 안 되면 알 수 없으니 부르는 쪽이 정한다. */
const isLocked = (offline: boolean) =>
  fetch('/api/open', { cache: 'no-store' }).then(
    (r) => r.status === 401,
    () => offline
  );

/**
 * 홈 화면 앱에는 새로고침 버튼이 없다. 잠시 떠났다가 돌아오면 새 내용으로 바꾸고,
 * 잠금을 켰으면 떠날 때 화면을 가리고 돌아왔을 때 아직 열려 있는지 서버에 묻는다.
 */
export function OnReturn({ lock }: { lock: boolean }) {
  const router = useRouter();

  useEffect(() => {
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
  }, []);

  useEffect(() => {
    let left = 0;
    const toLock = () =>
      window.location.replace(
        `/unlock?next=${encodeURIComponent(window.location.pathname + window.location.search)}`
      );

    const leave = () => {
      left ||= Date.now();
      if (lock) document.body.style.visibility = 'hidden';
    };
    const comeBack = async () => {
      if (!left) return;
      const long = Date.now() - left >= A_WHILE;
      // left를 남겨 두어, 뒤로 가기로 이 화면이 되살아나도 다시 확인한다.
      if (long && lock && (await isLocked(true))) return toLock();
      left = 0;
      document.body.style.visibility = '';
      repaint();
      if (long) router.refresh();
    };
    const onChange = () => (document.hidden ? leave() : void comeBack());

    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('pageshow', comeBack);
    const timer = lock
      ? setInterval(async () => {
          if (!document.hidden && (await isLocked(false))) toLock();
        }, 2 * A_WHILE)
      : undefined;
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      window.removeEventListener('pageshow', comeBack);
      clearInterval(timer);
      document.body.style.visibility = '';
    };
  }, [lock, router]);

  return null;
}

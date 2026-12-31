'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * 아이폰 홈 화면 앱은 화면이 바뀌면서 스크롤 위치가 달라지면, 손가락을 댈 때까지 하얗게 두고
 * 그리지 않을 때가 있다(WebKit 문제). 1px 움직였다가 되돌려서 바로 그리게 한다.
 * 그사이 손을 대면 멈춘다. 돌려주는 함수는 남은 움직임을 취소한다.
 */
export function repaint(): () => void {
  if (!('standalone' in navigator)) return () => {}; // 아이폰과 아이패드에만 있는 값

  let stopped = false;
  let moving = false;
  const stop = () => {
    stopped = true;
    window.removeEventListener('touchstart', stop);
  };
  const nudge = () => {
    if (stopped || moving) return;
    moving = true;
    const from = window.scrollY;
    const to = from > 0 ? from - 1 : 1;
    window.scrollTo(0, to);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        moving = false;
        if (Math.abs(window.scrollY - to) < 1) window.scrollTo(0, from);
      })
    );
  };

  window.addEventListener('touchstart', stop, { passive: true });
  requestAnimationFrame(nudge);
  // 밀어서 뒤로 갈 때는 움직이는 효과가 끝난 다음에 한 번 더 한다.
  setTimeout(() => {
    nudge();
    stop();
  }, 400);
  return stop;
}

/** 다른 화면이나 다른 달로 옮길 때마다 다시 그리게 한다. */
export function Repaint() {
  const at = `${usePathname()}?${useSearchParams()}`;
  useEffect(() => repaint(), [at]);
  return null;
}

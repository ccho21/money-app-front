'use client';

import { useEffect } from 'react';
import { MONTH_COOKIE, type Period } from '@/lib/month';

/** 보고 있는 달이나 기간을 하루 동안 기억한다. 홈이나 내역으로 돌아오면 여기부터 보여준다. */
export function RememberMonth({ month, range }: { month: string; range?: Period }) {
  const seen = range ? `${range.from}~${range.to}` : month;
  useEffect(() => {
    document.cookie = `${MONTH_COOKIE}=${seen}; path=/; max-age=86400; samesite=lax`;
  }, [seen]);
  return null;
}

/** 새 CSV를 올린 뒤에는 가장 최근 달부터 다시 보여준다. */
export const forgetMonth = () => {
  document.cookie = `${MONTH_COOKIE}=; path=/; max-age=0`;
};

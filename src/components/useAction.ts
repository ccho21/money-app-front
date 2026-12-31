'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import type { Result } from '@/server/actions';

/** 서버 액션을 실행하고, 실패하면 알려준다. */
export function useAction() {
  const [pending, start] = useTransition();
  const run = <T = object>(
    action: () => Promise<Result<T>>,
    onDone?: (result: { ok: true } & T) => void
  ) =>
    start(async () => {
      try {
        const result = await action();
        if (result.ok) onDone?.(result);
        else toast.error(result.message);
      } catch {
        toast.error('저장하지 못했어요. 다시 시도해 주세요.');
      }
    });
  return { pending, run };
}

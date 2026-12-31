import type { ReactNode } from 'react';
import { Equal, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';

/** 더 썼는지 덜 썼는지. 화살표와 색으로 보여주고, 말은 화면을 읽어 주는 기능에만 들려준다. */
export function Change({ cents, children }: { cents: number; children?: ReactNode }) {
  const [Icon, words, color] =
    cents > 0
      ? [TrendingUp, '더 씀', 'text-destructive']
      : cents < 0
        ? [TrendingDown, '덜 씀', 'text-primary']
        : [Equal, '똑같음', 'text-muted-foreground'];
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums', color)}>
      <Icon className='size-[1.1em] shrink-0' aria-hidden />
      {formatCents(Math.abs(cents))}
      {children}
      <span className='sr-only'>{words}</span>
    </span>
  );
}

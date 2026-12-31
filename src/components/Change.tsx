import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';

/** 더 썼는지 덜 썼는지. 색만으로 구분하지 않도록 화살표와 말을 함께 쓴다. */
export function Change({ cents, suffix = '' }: { cents: number; suffix?: string }) {
  const Icon = cents > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 tabular-nums',
        cents > 0 ? 'text-destructive' : 'text-primary'
      )}
    >
      <Icon className='size-[1.1em] shrink-0' aria-hidden />
      {formatCents(Math.abs(cents))} {cents > 0 ? '더' : '덜'}
      {suffix}
    </span>
  );
}

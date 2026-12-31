import Link from 'next/link';
import { ChevronRight, CopyCheck } from 'lucide-react';
import { listRefunds, listRepeats } from '@/server/data';

/** 중복 결제가 의심되거나 환불을 기다리는 거래가 있을 때만 보인다. */
export async function RepeatsLink() {
  const [repeats, refunds] = await Promise.all([listRepeats(), listRefunds()]);
  if (repeats.length + refunds.length === 0) return null;
  const arrived = refunds.filter((r) => r.refund).length;
  return (
    <Link
      href='/review/repeats'
      className='flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2 text-sm'
    >
      <CopyCheck className='text-warning size-4 shrink-0' aria-hidden />
      <span>
        {[
          repeats.length > 0 && `중복 결제 의심 ${repeats.length}건`,
          refunds.length > 0 &&
            `환불 확인 ${refunds.length}건${arrived > 0 ? ` (${arrived}건 들어옴)` : ''}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <ChevronRight className='text-muted-foreground ml-auto size-4 shrink-0' aria-hidden />
    </Link>
  );
}

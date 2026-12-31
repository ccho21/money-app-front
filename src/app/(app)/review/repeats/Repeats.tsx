'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAction } from '@/components/useAction';
import { formatCents } from '@/lib/money';
import { shortDate, weekday } from '@/lib/month';
import { answerRepeat, type RepeatAnswer } from '@/server/actions';
import type { listRefunds, listRepeats, Tx } from '@/server/data';

type Row = Omit<Tx, 'mixed'>;

/** 홈이나 확인 필요에서 들어온다. 보던 화면으로 돌아간다. */
export function BackButton() {
  const router = useRouter();
  return (
    <Button
      variant='ghost'
      className='-ml-3'
      onClick={() => (window.history.length > 1 ? router.back() : router.push('/review'))}
    >
      <ChevronLeft aria-hidden />
      뒤로
    </Button>
  );
}

function useAnswer() {
  const { pending, run } = useAction();
  const answer = (tx: Row, to: RepeatAnswer, message: string, refundId?: string) =>
    run(
      () => answerRepeat({ id: tx.id, answer: to, refundId }),
      ({ before }) =>
        toast.success(message, {
          duration: 10_000,
          action: {
            label: '되돌리기',
            onClick: () =>
              run(
                () => answerRepeat({ id: tx.id, answer: before }),
                () => toast.success('되돌렸어요.')
              ),
          },
        })
    );
  return { pending, answer };
}

function Charge({ tx, label }: { tx: Row; label?: string }) {
  return (
    <li>
      <Link href={`/transactions/${tx.id}`} className='flex min-h-11 items-center gap-2 text-sm'>
        <span>
          {shortDate(tx.date)} ({weekday(tx.date)}) · {tx.card} · {tx.category ?? '확인 필요'}
          {tx.note && <span className='block'>메모: {tx.note}</span>}
        </span>
        {label && <span className='text-warning ml-auto shrink-0'>{label}</span>}
      </Link>
    </li>
  );
}

function Title({ tx }: { tx: Row }) {
  return (
    <p className='flex justify-between gap-3 font-semibold'>
      <span className='min-w-0'>{tx.description}</span>
      <span className='shrink-0 tabular-nums'>{formatCents(tx.cents)}</span>
    </p>
  );
}

export function Repeats({ items }: { items: Awaited<ReturnType<typeof listRepeats>> }) {
  const { pending, answer } = useAnswer();
  return (
    <ul className='space-y-3'>
      {items.map(({ charge, earlier, reason }) => (
        <li key={charge.id} className='space-y-2 rounded-lg border p-4'>
          <Title tx={charge} />
          <p className='text-sm'>{reason} 결제됐어요.</p>
          <ul className='divide-y border-y'>
            <Charge tx={earlier} />
            <Charge tx={charge} label='이 거래가 중복인가요?' />
          </ul>
          <div className='grid grid-cols-2 gap-2 pt-1'>
            <Button
              variant='outline'
              disabled={pending}
              onClick={() => answer(charge, 'normal', '정상으로 뒀어요. 이 가게의 같은 금액은 이제 묻지 않아요.')}
            >
              정상이에요
            </Button>
            <Button
              variant='outline'
              disabled={pending}
              onClick={() => answer(charge, 'waiting', '합계에서 빼고 환불 확인에 넣었어요.')}
            >
              중복이에요
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Refunds({ items }: { items: Awaited<ReturnType<typeof listRefunds>> }) {
  const { pending, answer } = useAnswer();
  return (
    <ul className='space-y-3'>
      {items.map((tx) => (
        <li key={tx.id} className='space-y-2 rounded-lg border p-4'>
          <Title tx={tx} />
          <ul>
            <Charge tx={tx} />
          </ul>
          <p className='text-sm'>
            {tx.refund
              ? `${shortDate(tx.refund.date)}에 같은 금액이 환불됐어요. 이 환불도 합계에서 빼야 두 번 빠지지 않아요.`
              : '같은 금액의 환불이 아직 없어요. 가게나 카드사에 물어보세요.'}
          </p>
          <div className='grid grid-cols-2 gap-2 pt-1'>
            <Button
              variant='outline'
              disabled={pending}
              onClick={() => answer(tx, 'normal', '합계에 다시 넣었어요.')}
            >
              중복이 아니에요
            </Button>
            <Button
              variant={tx.refund ? 'default' : 'outline'}
              disabled={pending}
              onClick={() => answer(tx, 'refunded', '환불까지 확인했어요.', tx.refund?.id)}
            >
              {tx.refund ? '이 환불이 맞아요' : '환불받았어요'}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 잘못 답했으면 여기서 다시 물어보게 한다. */
export function Answered({ items }: { items: Row[] }) {
  const { pending, answer } = useAnswer();
  return (
    <ul>
      {items.map((tx) => (
        <li key={tx.id} className='flex items-center justify-between gap-3 border-b py-3'>
          <span className='min-w-0'>
            <span className='block'>{tx.description}</span>
            <span className='text-muted-foreground block text-sm'>
              {shortDate(tx.date)} · {formatCents(tx.cents)} ·{' '}
              {tx.repeat === 'normal' ? '정상' : '환불받음'}
            </span>
          </span>
          <Button
            size='sm'
            variant='outline'
            disabled={pending}
            onClick={() =>
              tx.repeat === 'normal'
                ? answer(tx, null, '다시 물어볼게요.')
                : answer(tx, 'waiting', '환불 확인으로 되돌렸어요.')
            }
          >
            다시 정하기
          </Button>
        </li>
      ))}
    </ul>
  );
}

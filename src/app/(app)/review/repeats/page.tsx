import { BackButton } from '@/components/BackButton';
import { listAnsweredRepeats, listRefunds, listRepeats } from '@/server/data';
import { Answered, Refunds, Repeats } from './Repeats';

/** 중복 결제가 의심되는 거래에 답하고, 돌려받을 돈을 챙긴다. */
export default async function RepeatsPage() {
  const [repeats, refunds, answered] = await Promise.all([
    listRepeats(),
    listRefunds(),
    listAnsweredRepeats(),
  ]);
  return (
    <div className='space-y-8'>
      <section className='space-y-3'>
        <BackButton fallback='/review' />
        <h1 className='text-lg font-semibold'>
          {repeats.length > 0
            ? `중복 결제가 의심되는 거래 ${repeats.length}건`
            : '중복 결제가 의심되는 거래가 없어요'}
        </h1>
        <p className='text-muted-foreground text-sm'>
          같은 가게에서 같은 금액이 며칠 안에 또 결제되면 물어봐요. 커피처럼 자주 되풀이되는 결제는
          묻지 않아요.
        </p>
        <Repeats items={repeats} />
      </section>
      {refunds.length > 0 && (
        <section className='space-y-3'>
          <h2 className='text-lg font-semibold'>환불 확인 {refunds.length}건</h2>
          <p className='text-muted-foreground text-sm'>
            중복이라 합계에서 뺀 거래예요. 돈을 돌려받았는지 확인해 주세요.
          </p>
          <Refunds items={refunds} />
        </section>
      )}
      {answered.length > 0 && (
        <details>
          <summary className='flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4'>
            이미 답한 거래 {answered.length}건 보기
          </summary>
          <Answered items={answered} />
        </details>
      )}
    </div>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { BackButton } from '@/components/BackButton';
import { TransactionList } from '@/components/TransactionList';
import { sharedWords, tellsShop } from '@/lib/shops';
import { formatCents } from '@/lib/money';
import { isUuid, type Search } from '@/lib/scope';
import { cn } from '@/lib/utils';
import {
  getTransaction,
  listByBankName,
  listCategories,
  listJoinWords,
  listShops,
  previewJoin,
} from '@/server/data';
import { JoinButton, ShopPicker } from './JoinShops';

/** 이름이 다르게 찍힌 가게를 합치기 전에, 무엇이 합쳐지는지 보여준다. */
export default async function JoinShopsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Search;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const tx = isUuid(id) ? await getTransaction(id) : null;
  if (!tx) notFound();

  const w = typeof search.w === 'string' ? search.w : '';
  const picked = /^\d{1,2}(\.\d{1,2})*$/.test(w) ? w.split('.').map(Number) : [];
  const to = typeof search.to === 'string' && isUuid(search.to) ? search.to : undefined;

  const [words, shops, categories, plan] = await Promise.all([
    listJoinWords(tx),
    listShops(),
    listCategories(),
    previewJoin({ id, picked, to }),
  ]);
  const items = plan ? await listByBankName(plan.shops.flatMap((s) => s.descriptions)) : [];
  const total = items.reduce((n, t) => n + (t.excluded ? 0 : t.cents), 0);
  const address = (next: number[]) => {
    const query = new URLSearchParams({
      ...(next.length > 0 && { w: next.join('.') }),
      ...(to && { to }),
    });
    return `/transactions/${id}/shop?${query}`;
  };
  const rule =
    plan?.rule &&
    (plan.rule.excluded
      ? '합계에서 제외'
      : categories.find((c) => c.id === plan.rule?.categoryId)?.name);

  return (
    <div className='space-y-5'>
      <div className='flex items-center gap-1'>
        <BackButton fallback={`/transactions/${id}`} />
        <h1 className='text-lg font-semibold'>가게 합치기</h1>
      </div>
      <p className='text-xl font-semibold'>{tx.merchantKey}</p>

      <section className='space-y-2'>
        <h2 className='text-sm'>이 단어가 들어간 거래와</h2>
        <div className='flex flex-wrap gap-2'>
          {words
            .filter(({ word }) => tellsShop(word))
            .map(({ word, index, others }) => {
              const on = picked.includes(index);
              const next = on
                ? picked.filter((i) => i !== index)
                : [...picked, index].sort((a, b) => a - b);
              return (
                <Link
                  key={index}
                  replace
                  scroll={false}
                  aria-current={on}
                  href={address(next)}
                  className={cn(
                    'flex h-11 items-center gap-2 rounded-full border px-4 text-sm',
                    on && 'bg-primary text-primary-foreground border-primary'
                  )}
                >
                  {word}
                  {others > 0 && <span className='tabular-nums opacity-70'>+{others}</span>}
                </Link>
              );
            })}
        </div>
      </section>

      <section className='space-y-2'>
        <h2 className='text-sm'>또는 이 가게와</h2>
        <ShopPicker
          shops={shops
            .filter((s) => s.name !== tx.merchantKey)
            .map((s) => ({ ...s, shared: sharedWords(tx.description, s.name).join('.') }))}
          value={to}
          picked={picked.join('.')}
          path={`/transactions/${id}/shop`}
        />
      </section>

      {plan && plan.shops.length < 2 && (
        <p className='text-muted-foreground py-4 text-center text-sm'>함께 합칠 다른 거래가 없어요.</p>
      )}
      {plan && plan.shops.length > 1 && (
        <section className='space-y-3'>
          <div>
            <h2 className='font-semibold'>{plan.join.name}</h2>
            <p className='text-3xl font-semibold tabular-nums'>{formatCents(total)}</p>
            <p className='text-muted-foreground text-sm'>{plan.count}건</p>
          </div>
          <ul className='border-t'>
            {plan.shops.map((s) => (
              <li key={s.name} className='border-b'>
                <details className='group'>
                  <summary className='flex min-h-12 list-none items-center gap-3 text-sm [&::-webkit-details-marker]:hidden'>
                    <span className='min-w-0 flex-1'>{s.name}</span>
                    <span className='text-muted-foreground tabular-nums'>{s.count}건</span>
                    <ChevronDown
                      className='text-muted-foreground size-4 shrink-0 group-open:rotate-180'
                      aria-hidden
                    />
                  </summary>
                  <div className='pl-3'>
                    <TransactionList
                      detailed
                      items={items.filter((t) => s.descriptions.includes(t.description))}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <p className='text-muted-foreground text-sm'>
            금액과 카테고리는 그대로예요. 다음에 올리는 CSV도 이렇게 합쳐요.
            {rule && ` 자동 분류는 ${rule}.`}
            {plan.rulesDiffer && ' 자동 분류가 서로 달라서, 다음부터는 자동으로 분류하지 않아요.'}
          </p>
          {plan.taken ? (
            <p className='text-sm'>이미 다르게 합친 이름이에요. 설정에서 먼저 되돌려 주세요.</p>
          ) : (
            <JoinButton id={id} picked={picked} to={to} count={plan.count} />
          )}
        </section>
      )}
    </div>
  );
}

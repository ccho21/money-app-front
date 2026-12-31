'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { FindOut } from '@/components/FindOut';
import { TransactionEditor } from '@/components/TransactionEditor';
import { Button } from '@/components/ui/button';
import type { Category, Tx } from '@/server/data';

export function EditTransaction({
  tx,
  categories,
  sameShop,
}: {
  tx: Tx;
  categories: Category[];
  sameShop: number;
}) {
  const router = useRouter();
  // 보던 목록으로 돌아가야 카드, 카테고리, 검색 조건이 그대로 남는다.
  const back = () =>
    window.history.length > 1
      ? router.back()
      : router.push(`/transactions?month=${tx.date.slice(0, 7)}`);
  return (
    <div className='space-y-5'>
      <div className='flex items-center gap-1'>
        <Button variant='ghost' className='-ml-3' onClick={back}>
          <ChevronLeft aria-hidden />
          뒤로
        </Button>
        <h1 className='text-lg font-semibold'>거래 수정</h1>
      </div>
      <TransactionEditor
        tx={tx}
        categories={categories}
        sameShop={sameShop}
        onSaved={back}
      />
      {!tx.categoryId && !tx.excluded && <FindOut tx={tx} />}
    </div>
  );
}

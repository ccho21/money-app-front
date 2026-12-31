'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { FindOut } from '@/components/FindOut';
import { storeMemo, TransactionEditor } from '@/components/TransactionEditor';
import { Button } from '@/components/ui/button';
import type { Category, Tx } from '@/server/data';

export function EditTransaction({
  tx,
  categories,
  sameShop,
  about,
}: {
  tx: Tx;
  categories: Category[];
  sameShop: number;
  about: React.ReactNode;
}) {
  const router = useRouter();
  const [memo, setMemo] = useState(tx.note ?? '');
  const undecided = !tx.categoryId && !tx.excluded;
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
        about={about}
        memo={memo}
        onMemo={setMemo}
        onSaveMemo={() =>
          storeMemo(
            tx.id,
            memo,
            undecided ? '메모를 저장했어요. 확인 필요의 모르는 거래에 모아뒀어요.' : undefined
          )
        }
        onSaved={back}
      />
      {undecided && <FindOut tx={tx} />}
    </div>
  );
}

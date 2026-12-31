'use client';

import { useRouter } from 'next/navigation';
import { TransactionEditor } from '@/components/TransactionEditor';
import { Button } from '@/components/ui/button';
import type { Category, Tx } from '@/server/data';

export function EditTransaction({ tx, categories }: { tx: Tx; categories: Category[] }) {
  const router = useRouter();
  const back = () => router.push(`/transactions?month=${tx.date.slice(0, 7)}`);
  return (
    <div className='space-y-5'>
      <h1 className='text-lg font-semibold'>거래 수정</h1>
      <TransactionEditor
        tx={tx}
        categories={categories}
        onSaved={back}
        secondary={
          <Button variant='ghost' onClick={back}>
            닫기
          </Button>
        }
      />
    </div>
  );
}

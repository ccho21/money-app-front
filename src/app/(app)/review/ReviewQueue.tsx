'use client';

import { useState } from 'react';
import { TransactionEditor } from '@/components/TransactionEditor';
import { Button } from '@/components/ui/button';
import type { Category, Tx } from '@/server/data';

export function ReviewQueue({
  items,
  total,
  categories,
}: {
  items: Tx[];
  total: number;
  categories: Category[];
}) {
  const [later, setLater] = useState<string[]>([]);
  const current = items.find((t) => !later.includes(t.id));

  if (!current) {
    return (
      <div className='space-y-4 pt-24 text-center'>
        <h1 className='text-xl font-semibold'>
          {total ? `나중에 볼 거래가 ${total}건 남았어요` : '확인할 거래가 없어요'}
        </h1>
        {total > 0 ? (
          <Button onClick={() => setLater([])}>다시 보기</Button>
        ) : (
          <p className='text-muted-foreground'>모두 정리됐어요.</p>
        )}
      </div>
    );
  }

  return (
    <div className='space-y-5'>
      <h1 className='text-lg font-semibold'>확인할 거래 {total}건</h1>
      <TransactionEditor
        key={current.id}
        tx={current}
        categories={categories}
        secondary={
          <Button variant='ghost' onClick={() => setLater([...later, current.id])}>
            나중에
          </Button>
        }
      />
    </div>
  );
}

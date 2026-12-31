'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAction } from '@/components/useAction';
import type { Join } from '@/lib/shops';
import { deleteCategory, deleteRule, saveCategory, splitShops } from '@/server/actions';
import type { Category } from '@/server/data';

export function CategoryList({ categories }: { categories: Category[] }) {
  const [editing, setEditing] = useState<{ id: string; name: string; confirm?: boolean } | null>(null);
  const [added, setAdded] = useState('');
  const { pending, run } = useAction();

  return (
    <section className='space-y-3'>
      <h2 className='font-semibold'>카테고리</h2>
      <ul>
        {categories.map((c) => (
          <li key={c.id} className='border-b py-2'>
            {editing?.id === c.id ? (
              <form
                className='space-y-2'
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => saveCategory(editing), () => setEditing(null));
                }}
              >
                <Input
                  autoFocus
                  aria-label='카테고리 이름'
                  maxLength={20}
                  value={editing.name}
                  onChange={(e) => setEditing({ id: c.id, name: e.target.value })}
                />
                <div className='flex flex-wrap gap-2'>
                  <Button size='sm' disabled={pending}>
                    저장
                  </Button>
                  <Button type='button' size='sm' variant='outline' onClick={() => setEditing(null)}>
                    취소
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant={editing.confirm ? 'destructive' : 'ghost'}
                    disabled={pending}
                    onClick={() =>
                      editing.confirm
                        ? run(() => deleteCategory(c.id), () => setEditing(null))
                        : setEditing({ ...editing, confirm: true })
                    }
                  >
                    {editing.confirm ? '정말 삭제' : '삭제'}
                  </Button>
                </div>
                {editing.confirm && (
                  <p className='text-muted-foreground text-sm'>
                    이 카테고리의 거래는 지워지지 않고 &ldquo;확인 필요&rdquo;로 돌아가요. 자동 분류
                    규칙은 함께 지워져요.
                  </p>
                )}
              </form>
            ) : (
              <button
                className='flex min-h-11 w-full items-center justify-between text-left'
                onClick={() => setEditing({ id: c.id, name: c.name })}
              >
                {c.name}
                <span className='text-muted-foreground text-sm'>수정</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className='flex gap-2'
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveCategory({ name: added }), () => setAdded(''));
        }}
      >
        <Input
          aria-label='새 카테고리 이름'
          placeholder='새 카테고리'
          maxLength={20}
          value={added}
          onChange={(e) => setAdded(e.target.value)}
        />
        <Button variant='outline' disabled={pending || !added.trim()}>
          추가
        </Button>
      </form>
    </section>
  );
}

/** 사람이 합친 가게. 되돌리면 은행이 준 이름대로 다시 나뉜다. */
export function JoinList({ joins }: { joins: Join[] }) {
  const { pending, run } = useAction();
  if (joins.length === 0) return null;
  return (
    <section className='space-y-3'>
      <h2 className='font-semibold'>합친 가게</h2>
      <ul>
        {joins.map((j) => (
          <li key={j.words} className='flex items-center justify-between gap-3 border-b py-1'>
            <span className='min-w-0 text-sm'>
              {j.name}
              <span className='text-muted-foreground block'>
                이름에 {j.words.replaceAll(' ', ', ')} 포함
              </span>
            </span>
            <Button
              size='icon'
              variant='ghost'
              disabled={pending}
              aria-label={`${j.name} 합치기 되돌리기`}
              onClick={() => run(() => splitShops(j.words), () => toast.success('되돌렸어요.'))}
            >
              <Undo2 aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RuleList({
  rules,
}: {
  rules: { merchantKey: string; excluded: boolean; category: string | null }[];
}) {
  const { pending, run } = useAction();
  return (
    <section className='space-y-3'>
      <h2 className='font-semibold'>내가 만든 자동 분류</h2>
      {rules.length === 0 && (
        <p className='text-muted-foreground text-sm'>
          거래를 분류하면 가맹점별로 여기에 쌓여요.
        </p>
      )}
      <ul>
        {rules.map((r) => (
          <li key={r.merchantKey} className='flex items-center justify-between gap-3 border-b py-1'>
            <span className='min-w-0 text-sm'>
              {r.merchantKey}
              <span className='text-muted-foreground block'>
                {r.excluded ? '합계에서 제외' : r.category}
              </span>
            </span>
            <Button
              size='sm'
              variant='ghost'
              disabled={pending}
              aria-label={`${r.merchantKey} 규칙 지우기`}
              onClick={() => run(() => deleteRule(r.merchantKey))}
            >
              지우기
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SignOutButton() {
  return (
    <Button variant='outline' onClick={() => signOut({ callbackUrl: '/auth/signin' })}>
      로그아웃
    </Button>
  );
}

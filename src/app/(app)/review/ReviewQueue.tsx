'use client';

import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { FindOut } from '@/components/FindOut';
import { storeMemo, TransactionEditor } from '@/components/TransactionEditor';
import { Button } from '@/components/ui/button';
import { saveTransaction, undoSave } from '@/server/actions';
import type { Category, Tx } from '@/server/data';

type Saved = Awaited<ReturnType<typeof saveTransaction>>;

interface Decision {
  key: number;
  tx: Tx;
  categoryId: string | null;
  remember: boolean;
  all: boolean;
  ids: string[]; // 이 결정으로 정해진 거래
  result: Promise<Saved>;
  saved?: Extract<Saved, { ok: true }>; // 없으면 저장 중
}

/**
 * 카테고리를 누르면 저장을 기다리지 않고 다음 거래를 보여준다.
 * trail은 지나온 거래(정했거나 건너뛴 것)이고, at이 끝이면 아직 안 본 거래를 보여준다.
 */
export function ReviewQueue({
  items,
  total,
  categories,
}: {
  items: Tx[];
  total: number;
  categories: Category[];
}) {
  const [{ trail, at }, setPlace] = useState<{ trail: Tx[]; at: number }>({ trail: [], at: 0 });
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [aside, setAsideIds] = useState<string[]>([]); // 모르는 거래로 모아둔 것
  const [memos, setMemos] = useState<Record<string, string>>({}); // 이 화면에서 적은 메모
  const [undoing, setUndoing] = useState(false);
  const lastTap = useRef(0);

  const decided = new Set(decisions.flatMap((d) => d.ids));
  const left = total - items.filter((t) => decided.has(t.id) || aside.includes(t.id)).length;
  const fresh = items.find((t) => !decided.has(t.id) && !trail.some((s) => s.id === t.id));
  const current = trail[at] ?? fresh;
  const currentDecision = current && decisions.findLast((d) => d.ids.includes(current.id));
  const last = decisions.at(-1);
  const saving = decisions.filter((d) => !d.saved).length;

  const go = (by: number) => setPlace((p) => ({ ...p, at: p.at + by }));
  const pass = (tx: Tx) =>
    setPlace((p) => ({ trail: p.trail[p.at] ? p.trail : [...p.trail, tx], at: p.at + 1 }));
  // 지나온 목록에서 빼면 아직 안 본 거래로 돌아간다.
  const forget = (id: string) =>
    setPlace((p) => {
      const i = p.trail.findIndex((t) => t.id === id);
      if (i < 0) return p;
      return { trail: p.trail.filter((t) => t.id !== id), at: i < p.at ? p.at - 1 : p.at };
    });
  const drop = (key: number) => setDecisions((prev) => prev.filter((d) => d.key !== key));

  const memoOf = (tx: Tx) => (memos[tx.id] ?? tx.note ?? '').trim();
  const hasNewMemo = (tx: Tx) => memoOf(tx) !== (tx.note ?? '');
  // 저장된 메모를 지나온 거래에도 적어 둔다.
  const noted = (id: string, note: string) =>
    setPlace((p) => ({ ...p, trail: p.trail.map((t) => (t.id === id ? { ...t, note } : t)) }));

  const hasBulk = (id: string) => decisions.some((d) => d.all && d.tx.id === id);

  const putAside = async (tx: Tx) => {
    const note = memoOf(tx);
    setAsideIds((prev) => [...prev, tx.id]);
    pass(tx);
    if (await storeMemo(tx.id, note, '모르는 거래에 모아뒀어요.')) return noted(tx.id, note);
    setAsideIds((prev) => prev.filter((id) => id !== tx.id));
    forget(tx.id);
  };
  const saveMemo = async (tx: Tx) => {
    const note = memoOf(tx);
    if (await storeMemo(tx.id, note)) noted(tx.id, note);
  };
  // 메모를 적고 넘기면 메모가 사라지지 않게 저장한다.
  const next = (tx: Tx) => {
    if (hasNewMemo(tx) && !currentDecision) return void putAside(tx);
    if (hasNewMemo(tx)) void saveMemo(tx);
    pass(tx);
  };

  const decide = async (
    tx: Tx,
    categoryId: string | null,
    remember: boolean,
    all = false
  ) => {
    // 두 번 눌러서 다음 거래까지 정해지는 것을 막는다.
    const key = Date.now();
    if (key - lastTap.current < 400) return;
    lastTap.current = key;

    // 이미 정한 거래를 다시 고르면 앞의 결정을 먼저 취소해서, 잘못 만든 자동 분류가 남지 않게 한다.
    const before = all
      ? undefined
      : decisions.findLast((d) => d.tx.id === tx.id && !d.all && !hasBulk(tx.id));
    const note = !all && hasNewMemo(tx) ? memoOf(tx) : undefined;
    const save = async (): Promise<Saved> => {
      const earlier = await before?.result;
      if (earlier?.ok && earlier.undo) {
        const undone = await undoSave(earlier.undo);
        if (!undone.ok) return undone;
      }
      return saveTransaction({ id: tx.id, categoryId, remember, all, note });
    };
    const result = save().catch(() => ({
      ok: false as const,
      message: '저장하지 못했어요. 인터넷 연결을 확인해 주세요.',
    }));
    const ids = all
      ? items.filter((t) => t.merchantKey === tx.merchantKey && !decided.has(t.id)).map((t) => t.id)
      : [tx.id];
    setDecisions((prev) => [
      ...prev.filter((d) => d !== before),
      { key, tx, categoryId, remember, all, ids, result },
    ]);
    if (!all) pass(tx);

    const saved = await result;
    if (saved.ok) {
      setDecisions((prev) => prev.map((d) => (d.key === key ? { ...d, saved } : d)));
      if (note !== undefined) noted(tx.id, note);
      return;
    }
    toast.error(`${tx.description}: ${saved.message}`);
    drop(key);
    if (!all) forget(tx.id);
  };

  const undo = async ({ key, tx, all, saved }: Decision) => {
    if (!saved?.undo) return;
    setUndoing(true);
    const result = await undoSave(saved.undo).catch(() => null);
    setUndoing(false);
    if (!result?.ok) {
      toast.error(result?.message ?? '되돌리지 못했어요. 다시 시도해 주세요.');
      return;
    }
    drop(key);
    // 되돌린 거래를 바로 다시 정할 수 있게 그 거래로 간다.
    if (!all) {
      setPlace((p) => {
        const i = p.trail.findIndex((t) => t.id === tx.id);
        return i < 0 ? p : { ...p, at: i };
      });
    }
  };

  const name = (id: string | null) =>
    id ? (categories.find((c) => c.id === id)?.name ?? '') : '합계에서 제외';

  const previous = (
    <Button
      variant='ghost'
      className='order-first'
      disabled={at === 0}
      onClick={() => go(-1)}
    >
      <ChevronLeft aria-hidden />
      이전
    </Button>
  );

  // 버튼 위치가 움직이지 않도록 카테고리 아래에 둔다.
  const lastDecision = last && (
    <section aria-label='방금 정한 거래' className='bg-muted space-y-2 rounded-lg p-3 text-left'>
      <p role='status' className='text-sm'>
        {last.tx.merchantKey} → <strong>{name(last.categoryId)}</strong>
        {!!last.saved?.alsoChanged && ` · 같은 가게 ${last.saved.alsoChanged}건도 바꿨어요`}
      </p>
      <div className='flex gap-2'>
        <Button
          size='sm'
          variant='outline'
          disabled={!last.saved || undoing}
          onClick={() => undo(last)}
        >
          {last.saved ? '되돌리기' : '저장 중'}
        </Button>
        {!!last.saved?.others && (
          <Button
            size='sm'
            variant='outline'
            className='flex-1'
            disabled={undoing}
            onClick={() => decide(last.tx, last.categoryId, last.remember, true)}
          >
            같은 가게 {last.saved.others}건도 모두 바꾸기
          </Button>
        )}
      </div>
    </section>
  );

  if (!current) {
    return (
      <div className='space-y-4 pt-16 text-center'>
        <h1 className='text-xl font-semibold'>
          {saving
            ? '저장하고 있어요'
            : left > 0
              ? `건너뛴 거래가 ${left}건 있어요`
              : '확인할 거래가 없어요'}
        </h1>
        {left === 0 && !saving && <p className='text-muted-foreground'>모두 정리됐어요.</p>}
        <div className='flex justify-center gap-2'>
          {at > 0 && previous}
          {left > 0 && (
            <Button
              onClick={() =>
                setPlace((p) => {
                  const done = p.trail.filter((t) => decided.has(t.id) || aside.includes(t.id));
                  return { trail: done, at: done.length };
                })
              }
            >
              건너뛴 거래 보기
            </Button>
          )}
        </div>
        {lastDecision}
      </div>
    );
  }

  return (
    <div className='space-y-4'>
      <div className='flex items-baseline justify-between gap-3'>
        <h1 className='font-semibold'>{left}건 남았어요</h1>
        <p className='text-muted-foreground text-sm'>
          {saving
            ? '저장 중'
            : currentDecision
              ? `정한 거래: ${name(currentDecision.categoryId)}`
              : last
                ? '여기까지 저장됐어요'
                : '누르면 바로 저장돼요'}
        </p>
      </div>
      <TransactionEditor
        key={`${current.id}-${currentDecision?.key ?? ''}`}
        tx={
          currentDecision
            ? {
                ...current,
                categoryId: currentDecision.categoryId,
                excluded: currentDecision.categoryId === null,
              }
            : current
        }
        categories={categories}
        memo={memos[current.id] ?? current.note ?? ''}
        onMemo={(memo) => setMemos((prev) => ({ ...prev, [current.id]: memo }))}
        onSaveMemo={() => (currentDecision ? saveMemo(current) : putAside(current))}
        onDecide={(categoryId, remember) => decide(current, categoryId, remember)}
        onSaved={() => {
          // 금액을 나누면 거래가 달라지므로 지나온 목록에서 뺀다. "정한 거래"에서 고칠 수 있다.
          forget(current.id);
          setDecisions((prev) => prev.filter((d) => d.tx.id !== current.id));
        }}
        secondary={
          <>
            {previous}
            <Button variant='ghost' className='ml-auto' onClick={() => next(current)}>
              {trail[at] || hasNewMemo(current) ? '다음' : '건너뛰기'}
              <ChevronRight aria-hidden />
            </Button>
          </>
        }
      />
      {!currentDecision && (
        <FindOut key={current.id} tx={current} onAside={() => putAside(current)} />
      )}
      {lastDecision}
    </div>
  );
}

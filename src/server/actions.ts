'use server';

import { randomUUID } from 'node:crypto';
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { changeItem, type ItemRow } from '@/lib/household';
import { guessCategoryKey, isManualCategory, isMixedMerchant } from '@/lib/import/merchant';
import { importKeys } from '@/lib/import/statement';
import { isMonth } from '@/lib/month';
import { shopOf } from '@/lib/shops';
import { getCurrentUser } from './auth';
import { itemColumns, listClues, listJoins, listSameShop, previewJoin } from './data';
import { getDb } from './db';
import {
  accounts,
  categories,
  merchantRules,
  monthlyItems,
  repeatAnswer,
  shopJoins,
  transactions,
} from './db/schema';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const fail = (message: string) => ({ ok: false as const, message });

// 서버 액션은 화면을 거치지 않고도 호출할 수 있어서 매번 로그인을 확인한다.
async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error('Unauthorized');
  return user;
}

const refresh = () => revalidatePath('/', 'layout');

const importSchema = z.object({
  card: z.string().trim().min(1).max(40),
  rows: z
    .array(
      z.object({
        date: z.iso.date(),
        description: z.string().trim().min(1).max(300),
        cents: z.number().int().min(-100_000_000).max(100_000_000),
        isPayment: z.boolean(),
      })
    )
    .min(1)
    .max(5000),
});

export async function importStatement(
  input: z.input<typeof importSchema>
): Promise<Result<{ added: number; duplicates: number; toReview: number }>> {
  const user = await requireUser();
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return fail('파일 내용을 읽을 수 없어요.');
  const { card, rows } = parsed.data;

  const result = await getDb().transaction(async (tx) => {
    await tx.insert(accounts).values({ name: card, type: 'CARD' }).onConflictDoNothing();
    const [account] = await tx.select().from(accounts).where(eq(accounts.name, card));

    const rules = new Map(
      (await tx.select().from(merchantRules)).map((r) => [r.merchantKey, r])
    );
    const byKey = new Map(
      (await tx.select({ id: categories.id, key: categories.key }).from(categories)).map(
        (c) => [c.key, c.id]
      )
    );

    const joins = await listJoins(tx);
    const keys = importKeys(card, rows);
    const values = rows.map((r, i) => {
      const merchant = shopOf(r.description, joins);
      const rule = isMixedMerchant(r.description) ? undefined : rules.get(merchant);
      const guess = guessCategoryKey(r.description);
      const excluded = r.isPayment || (rule?.excluded ?? false);
      return {
        type: 'expense' as const,
        amountCents: r.cents,
        date: r.date,
        accountId: account.id,
        description: r.description,
        merchantKey: merchant,
        importKey: keys[i],
        excluded,
        categoryId: excluded
          ? null
          : (rule?.categoryId ?? (guess && byKey.get(guess)) ?? null),
        createdBy: user.id,
      };
    });

    let added = 0;
    let toReview = 0;
    for (let i = 0; i < values.length; i += 500) {
      const saved = await tx
        .insert(transactions)
        .values(values.slice(i, i + 500))
        .onConflictDoNothing({ target: transactions.importKey })
        .returning({ categoryId: transactions.categoryId, excluded: transactions.excluded });
      added += saved.length;
      toReview += saved.filter((s) => !s.categoryId && !s.excluded).length;
    }
    return { added, duplicates: values.length - added, toReview };
  });

  refresh();
  return { ok: true, ...result };
}

const noteSchema = z.string().trim().max(100);

const saveSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid().nullable(), // null이면 합계에서 제외
  remember: z.boolean(), // 다음에 올리는 CSV부터 같은 가게를 이렇게 분류
  all: z.boolean().default(false), // 지금까지 저장된 같은 가게 거래도 함께 바꾸기
  split: z.object({ cents: z.number().int().positive(), categoryId: z.uuid() }).optional(),
  note: noteSchema.optional(), // 없으면 저장된 메모를 그대로 둔다
});

const choice = z.object({ categoryId: z.uuid().nullable(), excluded: z.boolean() });

// 되돌릴 때 쓸 값. after는 저장한 값이고, 나머지는 저장하기 전의 값이다.
const undoSchema = choice.extend({
  id: z.uuid(),
  reviewed: z.boolean(),
  after: choice,
  rule: z.object({ merchantKey: z.string().max(300), before: choice.nullable() }).optional(),
  others: z
    .array(z.object({ id: z.uuid(), categoryId: z.uuid().nullable(), reviewed: z.boolean() }))
    .max(10_000),
});
export type Undo = z.infer<typeof undoSchema>;

// alsoChanged: 함께 바꾼 같은 가게 거래 수, others: 아직 다르게 분류된 같은 가게 거래 수
type Saved = Result<{ alsoChanged: number; others: number; undo?: Undo }>;

export async function saveTransaction(input: z.input<typeof saveSchema>): Promise<Saved> {
  await requireUser();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return fail('입력한 내용을 확인해 주세요.');
  const { id, categoryId, remember, all, split, note } = parsed.data;
  const excluded = categoryId === null;

  const result = await getDb().transaction(async (tx): Promise<Saved> => {
    const [current] = await tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, id))
      .for('update');
    if (!current) return fail('거래를 찾을 수 없어요.');
    if (split && split.cents >= current.amountCents) {
      return fail('나눌 금액은 전체 금액보다 작아야 해요.');
    }

    await tx
      .update(transactions)
      .set({
        categoryId,
        excluded,
        reviewed: true,
        amountCents: current.amountCents - (split?.cents ?? 0),
        note: note === undefined ? undefined : note || null,
      })
      .where(eq(transactions.id, id));

    if (split) {
      await tx.insert(transactions).values({
        type: current.type,
        amountCents: split.cents,
        date: current.date,
        accountId: current.accountId,
        categoryId: split.categoryId,
        description: current.description,
        merchantKey: current.merchantKey,
        reviewed: true,
        createdBy: current.createdBy,
      });
      return { ok: true, alsoChanged: 0, others: 0 };
    }

    const undo: Undo = {
      id,
      categoryId: current.categoryId,
      excluded: current.excluded,
      reviewed: current.reviewed,
      after: { categoryId, excluded },
      others: [],
    };
    const [picked] = categoryId
      ? await tx
          .select({ key: categories.key })
          .from(categories)
          .where(eq(categories.id, categoryId))
      : [];
    if (isManualCategory(picked?.key) || isMixedMerchant(current.description)) {
      return { ok: true, alsoChanged: 0, others: 0, undo };
    }

    if (remember) {
      const [before] = await tx
        .select({ categoryId: merchantRules.categoryId, excluded: merchantRules.excluded })
        .from(merchantRules)
        .where(eq(merchantRules.merchantKey, current.merchantKey));
      undo.rule = { merchantKey: current.merchantKey, before: before ?? null };
      await tx
        .insert(merchantRules)
        .values({ merchantKey: current.merchantKey, categoryId, excluded })
        .onConflictDoUpdate({
          target: merchantRules.merchantKey,
          set: { categoryId, excluded },
        });
    }

    const others = (await listSameShop(current, tx)).filter(
      (t) => excluded || t.categoryId !== categoryId
    );
    if (!all || others.length === 0) {
      return { ok: true, alsoChanged: 0, others: others.length, undo };
    }
    await tx
      .update(transactions)
      .set({ categoryId, excluded, reviewed: true })
      .where(inArray(transactions.id, others.map((t) => t.id)));
    return { ok: true, alsoChanged: others.length, others: 0, undo: { ...undo, others } };
  });

  if (result.ok) refresh();
  return result;
}

/** 저장을 취소한다. 그 뒤에 다시 바뀐 값과 메모는 건드리지 않는다. 나눈 거래는 되돌리지 않는다. */
export async function undoSave(input: Undo): Promise<Result> {
  await requireUser();
  const parsed = undoSchema.safeParse(input);
  if (!parsed.success) return fail('되돌릴 수 없어요.');
  const { id, categoryId, excluded, reviewed, after, rule, others } = parsed.data;
  const unchanged = (t: typeof transactions | typeof merchantRules) =>
    and(
      after.categoryId ? eq(t.categoryId, after.categoryId) : isNull(t.categoryId),
      eq(t.excluded, after.excluded)
    );

  const done = await getDb().transaction(async (tx) => {
    const restored = await tx
      .update(transactions)
      .set({ categoryId, excluded, reviewed })
      .where(and(eq(transactions.id, id), unchanged(transactions)))
      .returning({ id: transactions.id });
    if (restored.length === 0) return false;

    if (rule) {
      const same = and(eq(merchantRules.merchantKey, rule.merchantKey), unchanged(merchantRules));
      if (rule.before) await tx.update(merchantRules).set(rule.before).where(same);
      else await tx.delete(merchantRules).where(same);
    }
    for (const group of Map.groupBy(others, (t) => `${t.categoryId}|${t.reviewed}`).values()) {
      const [{ categoryId, reviewed }] = group;
      await tx
        .update(transactions)
        .set({ categoryId, reviewed, excluded: false })
        .where(and(inArray(transactions.id, group.map((t) => t.id)), unchanged(transactions)));
    }
    return true;
  });
  if (!done) return fail('그 뒤에 다시 바뀐 거래라 되돌릴 수 없어요.');

  refresh();
  return { ok: true };
}

/** 메모만 저장한다. 아직 정하지 않은 거래는 메모가 비어 있어도 "모르는 거래"로 모인다. */
export async function saveNote(input: { id: string; note: string }): Promise<Result> {
  await requireUser();
  const parsed = z.object({ id: z.uuid(), note: noteSchema }).safeParse(input);
  if (!parsed.success) return fail('메모는 100자까지 적을 수 있어요.');
  const { id, note } = parsed.data;
  const { categoryId, excluded } = transactions;
  const saved = await getDb()
    .update(transactions)
    .set({ note: note || sql`case when ${categoryId} is null and not ${excluded} then '' end` })
    .where(eq(transactions.id, id))
    .returning({ id: transactions.id });
  if (saved.length === 0) return fail('거래를 찾을 수 없어요.');
  refresh();
  return { ok: true };
}

const answerSchema = z.object({
  id: z.uuid(),
  answer: z.enum(repeatAnswer.enumValues).nullable(), // null이면 다시 묻는다
  refundId: z.uuid().optional(), // 이 거래를 돌려받은 환불
});
export type RepeatAnswer = z.infer<typeof answerSchema>['answer'];

/**
 * 중복 결제인지 답한다. 중복이면 합계에서 뺀다.
 * 돌려받은 환불도 함께 빼야 같은 금액이 합계에서 두 번 빠지지 않는다.
 */
export async function answerRepeat(
  input: z.input<typeof answerSchema>
): Promise<Result<{ before: RepeatAnswer }>> {
  await requireUser();
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return fail('거래를 찾을 수 없어요.');
  const { id, answer, refundId } = parsed.data;

  const result = await getDb().transaction(async (tx): Promise<Result<{ before: RepeatAnswer }>> => {
    const [current] = await tx
      .select()
      .from(transactions)
      .where(eq(transactions.id, id))
      .for('update');
    if (!current || current.amountCents <= 0) return fail('거래를 찾을 수 없어요.');
    const before = current.repeat;
    if (current.excluded && before !== 'waiting' && before !== 'refunded') {
      return fail('이미 합계에서 뺀 거래예요.');
    }
    const refund = and(
      eq(transactions.merchantKey, current.merchantKey),
      eq(transactions.amountCents, -current.amountCents),
      gte(transactions.date, current.date)
    );
    if (answer === 'refunded' && refundId) {
      const taken = await tx
        .update(transactions)
        .set({ excluded: true, repeat: 'refunded' })
        .where(and(refund, eq(transactions.id, refundId), eq(transactions.excluded, false)))
        .returning({ id: transactions.id });
      if (taken.length === 0) return fail('이미 처리한 환불이에요. 화면을 새로 열어주세요.');
    }
    if (before === 'refunded' && answer !== 'refunded') {
      const [used] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(and(refund, eq(transactions.repeat, 'refunded'), eq(transactions.excluded, true)))
        .limit(1);
      if (used) {
        await tx
          .update(transactions)
          .set({ excluded: false, repeat: null })
          .where(eq(transactions.id, used.id));
      }
    }
    await tx
      .update(transactions)
      .set({ repeat: answer, excluded: answer === 'waiting' || answer === 'refunded' })
      .where(eq(transactions.id, id));
    return { ok: true, before };
  });
  if (result.ok) refresh();
  return result;
}

export async function loadClues(id: string) {
  await requireUser();
  return listClues(z.uuid().parse(id));
}

const nameSchema = z.string().trim().min(1).max(20);

export async function saveCategory(input: { id?: string; name: string }): Promise<Result> {
  await requireUser();
  const name = nameSchema.safeParse(input.name);
  const id = z.uuid().optional().safeParse(input.id);
  if (!name.success || !id.success) return fail('이름은 1~20자로 적어주세요.');

  const db = getDb();
  const [same] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.name, name.data));
  if (same && same.id !== id.data) return fail('같은 이름의 카테고리가 이미 있어요.');

  if (id.data) {
    await db.update(categories).set({ name: name.data }).where(eq(categories.id, id.data));
  } else {
    await db.insert(categories).values({
      name: name.data,
      type: 'expense',
      icon: 'tag',
      sortOrder: sql`(select coalesce(max(${categories.sortOrder}), 0) + 10 from ${categories})`,
    });
  }
  refresh();
  return { ok: true };
}

/** 이 카테고리의 거래는 지워지지 않고 "확인 필요"로 돌아간다. */
export async function deleteCategory(id: string): Promise<Result> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return fail('카테고리를 찾을 수 없어요.');
  await getDb().transaction(async (tx) => {
    await tx
      .update(transactions)
      .set({ categoryId: null, reviewed: false })
      .where(eq(transactions.categoryId, id));
    await tx.delete(categories).where(eq(categories.id, id));
  });
  refresh();
  return { ok: true };
}

/** "줄일 수 있는 지출"에 넣거나 뺀다. */
export async function setReducible(input: { id: string; reducible: boolean }): Promise<Result> {
  await requireUser();
  const parsed = z.object({ id: z.uuid(), reducible: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail('카테고리를 찾을 수 없어요.');
  const { id, reducible } = parsed.data;
  await getDb().update(categories).set({ reducible }).where(eq(categories.id, id));
  refresh();
  return { ok: true };
}

const monthSchema = z.string().refine(isMonth);

const paydaySchema = z.iso.date().nullable().default(null);
const reachSchema = z.enum(['all', 'from', 'only']);

const itemSchema = z.object({
  seriesId: z.uuid().optional(), // 있으면 고치고, 없으면 새로 적는다
  month: monthSchema, // 보고 있는 달
  reach: reachSchema,
  day: paydaySchema, // 2주마다 받는 월급에서 고른 줄의 월급날
  type: z.enum(['income', 'expense']),
  name: z.string().trim().min(1).max(30),
  cents: z.number().int().positive().max(100_000_000),
  payday: paydaySchema, // 2주마다 받는 월급의 월급날 하루
});

// 되돌릴 때 쓸, 바꾸기 전의 줄들
type Changed = Result<{ seriesId: string; before: ItemRow[] }>;

/** 항목 하나의 줄들을 새로 계산한 줄들로 바꾼다. */
async function replaceItem(
  seriesId: string,
  userId: string,
  change: (rows: ItemRow[]) => ItemRow[] | null
): Promise<Changed> {
  const result = await getDb().transaction(async (tx): Promise<Changed> => {
    const mine = eq(monthlyItems.seriesId, seriesId);
    const before = await tx.select(itemColumns).from(monthlyItems).where(mine).for('update');
    const rows = change(before);
    if (!rows) return fail('이미 지운 항목이에요.');
    await tx.delete(monthlyItems).where(mine);
    if (rows.length > 0) {
      await tx
        .insert(monthlyItems)
        .values(
          rows.map(({ cents, ...r }) => ({ ...r, seriesId, amountCents: cents, createdBy: userId }))
        );
    }
    return { ok: true, seriesId, before };
  });
  if (result.ok) refresh();
  return result;
}

export async function saveItem(input: z.input<typeof itemSchema>): Promise<Changed> {
  const user = await requireUser();
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) return fail('이름과 0보다 큰 금액을 적어주세요.');
  const { seriesId = randomUUID(), month, reach, day, ...next } = parsed.data;
  if (day && day.slice(0, 7) !== month) return fail('이 달의 월급날이 아니에요.');
  return replaceItem(seriesId, user.id, (rows) =>
    parsed.data.seriesId && rows.length === 0
      ? null
      : changeItem(rows, { ...next, seriesId }, { reach, month, day })
  );
}

const removeSchema = itemSchema
  .pick({ month: true, reach: true, day: true })
  .extend({ seriesId: z.uuid() });

export async function deleteItem(input: z.input<typeof removeSchema>): Promise<Changed> {
  const user = await requireUser();
  const parsed = removeSchema.safeParse(input);
  if (!parsed.success) return fail('항목을 찾을 수 없어요.');
  const { seriesId, ...where } = parsed.data;
  return replaceItem(seriesId, user.id, (rows) =>
    rows.length === 0 ? null : changeItem(rows, { ...rows[0], cents: 0 }, where)
  );
}

const restoreSchema = z.object({
  seriesId: z.uuid(),
  before: z
    .array(
      itemSchema
        .pick({ month: true, type: true, name: true, payday: true })
        .extend({ everyMonth: z.boolean(), cents: z.number().int().min(0).max(100_000_000) })
    )
    .max(1000),
});

/** 항목을 바꾸기 전으로 되돌린다. */
export async function restoreItem(input: z.input<typeof restoreSchema>): Promise<Changed> {
  const user = await requireUser();
  const parsed = restoreSchema.safeParse(input);
  if (!parsed.success) return fail('되돌릴 수 없어요.');
  const { seriesId, before } = parsed.data;
  return replaceItem(seriesId, user.id, () => before.map((r) => ({ ...r, seriesId })));
}

export async function deleteRule(key: string): Promise<Result> {
  await requireUser();
  await getDb().delete(merchantRules).where(eq(merchantRules.merchantKey, String(key)));
  refresh();
  return { ok: true };
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/** 합친 가게가 바뀌면 거래에 저장된 가게 이름을 다시 계산한다. 금액, 카테고리, 메모는 그대로 둔다. */
async function renameShops(tx: Tx) {
  const joins = await listJoins(tx);
  const { description, merchantKey } = transactions;
  const stored = await tx.selectDistinct({ description, merchantKey }).from(transactions);
  const moved = stored
    .map((s) => ({ ...s, shop: shopOf(s.description, joins) }))
    .filter((s) => s.shop !== s.merchantKey);
  for (const [shop, names] of Map.groupBy(moved, (s) => s.shop)) {
    await tx
      .update(transactions)
      .set({ merchantKey: shop })
      .where(inArray(description, names.map((n) => n.description)));
  }
}

const joinSchema = z.object({
  id: z.uuid(),
  picked: z.array(z.number().int().min(0).max(100)).max(100), // 이름에서 고른 단어의 번호
  to: z.uuid().optional(), // 이미 있는 가게와 합칠 때, 그 가게의 거래 하나
});
type Joined = Result<{ words: string; name: string; count: number }>;

/** 이름이 다르게 찍힌 가게를 한 가게로 합친다. 다음에 올리는 CSV에도 적용된다. */
export async function joinShops(input: z.input<typeof joinSchema>): Promise<Joined> {
  const user = await requireUser();
  const parsed = joinSchema.safeParse(input);
  if (!parsed.success) return fail('합칠 가게를 찾을 수 없어요.');

  const result = await getDb().transaction(async (tx): Promise<Joined> => {
    const plan = await previewJoin(parsed.data, tx);
    if (!plan || plan.shops.length < 2) return fail('합칠 가게를 찾을 수 없어요.');
    if (plan.taken) return fail('이미 다르게 합친 이름이에요. 설정에서 먼저 되돌려 주세요.');
    const { words, name } = plan.join;
    await tx.insert(shopJoins).values({ words, name, createdBy: user.id });
    if (plan.rule) {
      const { categoryId, excluded } = plan.rule;
      await tx
        .insert(merchantRules)
        .values({ merchantKey: name, categoryId, excluded })
        .onConflictDoNothing();
    }
    await renameShops(tx);
    return { ok: true, words, name, count: plan.count };
  });
  if (result.ok) refresh();
  return result;
}

/** 합친 가게를 되돌린다. 합치면서 만든 자동 분류 규칙도, 그 이름의 거래가 남지 않으면 지운다. */
export async function splitShops(words: string): Promise<Result> {
  await requireUser();
  await getDb().transaction(async (tx) => {
    const same = eq(shopJoins.words, String(words));
    // 한 트랜잭션에서 저장한 줄은 created_at이 같다.
    const [made] = await tx
      .select({ name: merchantRules.merchantKey })
      .from(merchantRules)
      .innerJoin(
        shopJoins,
        and(
          eq(shopJoins.name, merchantRules.merchantKey),
          eq(shopJoins.createdAt, merchantRules.createdAt)
        )
      )
      .where(same);
    await tx.delete(shopJoins).where(same);
    await renameShops(tx);
    if (made && (await tx.$count(transactions, eq(transactions.merchantKey, made.name))) === 0) {
      await tx.delete(merchantRules).where(eq(merchantRules.merchantKey, made.name));
    }
  });
  refresh();
  return { ok: true };
}

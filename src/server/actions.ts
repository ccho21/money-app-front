'use server';

import { and, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { guessCategoryKey, isMixedMerchant, merchantKey } from '@/lib/import/merchant';
import { importKeys } from '@/lib/import/statement';
import { getCurrentUser } from './auth';
import { getDb } from './db';
import { accounts, categories, merchantRules, transactions } from './db/schema';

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

    const keys = importKeys(card, rows);
    const values = rows.map((r, i) => {
      const merchant = merchantKey(r.description);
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

const saveSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid().nullable(), // null이면 합계에서 제외
  remember: z.boolean(),
  split: z.object({ cents: z.number().int().positive(), categoryId: z.uuid() }).optional(),
});

export async function saveTransaction(
  input: z.input<typeof saveSchema>
): Promise<Result<{ alsoChanged: number }>> {
  await requireUser();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return fail('입력한 내용을 확인해 주세요.');
  const { id, categoryId, remember, split } = parsed.data;
  const excluded = categoryId === null;

  const result = await getDb().transaction(async (tx): Promise<Result<{ alsoChanged: number }>> => {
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
      return { ok: true, alsoChanged: 0 };
    }

    if (!remember || isMixedMerchant(current.description)) {
      return { ok: true, alsoChanged: 0 };
    }

    await tx
      .insert(merchantRules)
      .values({ merchantKey: current.merchantKey, categoryId, excluded })
      .onConflictDoUpdate({
        target: merchantRules.merchantKey,
        set: { categoryId, excluded },
      });

    // 같은 가맹점 중 사람이 직접 고르지 않은 것만 함께 바꾼다. 카드 대금 납부는 건드리지 않는다.
    const changed = await tx
      .update(transactions)
      .set({ categoryId, excluded })
      .where(
        and(
          eq(transactions.merchantKey, current.merchantKey),
          eq(transactions.reviewed, false),
          eq(transactions.excluded, false),
          ne(transactions.id, id),
          categoryId
            ? or(isNull(transactions.categoryId), ne(transactions.categoryId, categoryId))
            : sql`true`
        )
      )
      .returning({ id: transactions.id });
    return { ok: true, alsoChanged: changed.length };
  });

  if (result.ok) refresh();
  return result;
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

export async function deleteRule(key: string): Promise<Result> {
  await requireUser();
  await getDb().delete(merchantRules).where(eq(merchantRules.merchantKey, String(key)));
  refresh();
  return { ok: true };
}

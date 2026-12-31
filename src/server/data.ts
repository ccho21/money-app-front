import 'server-only';
import { and, asc, desc, eq, gte, ilike, isNull, lt, max, sql, type SQL } from 'drizzle-orm';
import { isMixedMerchant } from '@/lib/import/merchant';
import { monthRange } from '@/lib/month';
import { getDb } from './db';
import { accounts, categories, merchantRules, transactions } from './db/schema';

export interface Scope {
  month: string;
  accountId?: string;
}

const inScope = ({ month, accountId }: Scope): SQL[] => {
  const { from, before } = monthRange(month);
  return [
    gte(transactions.date, from),
    lt(transactions.date, before),
    ...(accountId ? [eq(transactions.accountId, accountId)] : []),
  ];
};

// "확인 필요" = 합계에 들어가는데 카테고리가 없는 거래
const needsReview = and(
  isNull(transactions.categoryId),
  eq(transactions.excluded, false)
);

export async function latestMonth(): Promise<string | null> {
  const [row] = await getDb().select({ d: max(transactions.date) }).from(transactions);
  return row?.d?.slice(0, 7) ?? null;
}

export const listAccounts = () =>
  getDb()
    .select({ id: accounts.id, name: accounts.name })
    .from(accounts)
    .orderBy(asc(accounts.createdAt));

export const listCategories = () =>
  getDb()
    .select({ id: categories.id, name: categories.name, icon: categories.icon })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

export type Category = Awaited<ReturnType<typeof listCategories>>[number];

/** 카테고리별 합계. categoryId가 null이면 "확인 필요". */
export async function spendingByCategory(scope: Scope) {
  const rows = await getDb()
    .select({
      categoryId: transactions.categoryId,
      cents: sql<string>`sum(${transactions.amountCents})`,
      count: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(and(...inScope(scope), eq(transactions.excluded, false)))
    .groupBy(transactions.categoryId);
  return rows.map((r) => ({
    categoryId: r.categoryId,
    cents: Number(r.cents),
    count: Number(r.count),
  }));
}

export async function countToReview(): Promise<number> {
  return getDb().$count(transactions, needsReview);
}

const txColumns = {
  id: transactions.id,
  date: transactions.date,
  description: transactions.description,
  merchantKey: transactions.merchantKey,
  cents: transactions.amountCents,
  excluded: transactions.excluded,
  categoryId: transactions.categoryId,
  category: categories.name,
  card: accounts.name,
};

const selectTx = () =>
  getDb()
    .select(txColumns)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId));

const withMixed = <T extends { description: string }>(t: T) => ({
  ...t,
  mixed: isMixedMerchant(t.description),
});

export type Tx = Awaited<ReturnType<typeof listTransactions>>[number];

export async function listTransactions(
  scope: Scope & { categoryId?: string; q?: string }
) {
  const where = inScope(scope);
  if (scope.categoryId === 'none') where.push(needsReview!);
  else if (scope.categoryId) where.push(eq(transactions.categoryId, scope.categoryId));
  if (scope.q) {
    where.push(ilike(transactions.description, `%${scope.q.replace(/[\\%_]/g, '\\$&')}%`));
  }
  const rows = await selectTx()
    .where(and(...where))
    .orderBy(desc(transactions.date), asc(transactions.description), asc(transactions.id));
  return rows.map(withMixed);
}

export async function listToReview(limit = 100) {
  const rows = await selectTx()
    .where(needsReview)
    .orderBy(desc(transactions.date), asc(transactions.description), asc(transactions.id))
    .limit(limit);
  return rows.map(withMixed);
}

export async function getTransaction(id: string) {
  const [row] = await selectTx().where(eq(transactions.id, id));
  return row ? withMixed(row) : null;
}

export const listRules = () =>
  getDb()
    .select({
      merchantKey: merchantRules.merchantKey,
      excluded: merchantRules.excluded,
      category: categories.name,
    })
    .from(merchantRules)
    .leftJoin(categories, eq(categories.id, merchantRules.categoryId))
    .orderBy(asc(merchantRules.merchantKey));

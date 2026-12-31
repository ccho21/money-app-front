import 'server-only';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { isManualCategory, isMixedMerchant } from '@/lib/import/merchant';
import { parseCents } from '@/lib/money';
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

// "모르는 거래" = 확인 필요 중에서 메모를 남기고 미뤄둔 것. 메모가 빈 글자여도 된다.
const unknown = and(needsReview, isNotNull(transactions.note));

// "정한 거래" = 직접 고른 것과, 그때 만든 규칙으로 자동 분류된 것
const isDecided = () =>
  and(
    or(isNotNull(transactions.categoryId), eq(transactions.excluded, true)),
    or(
      eq(transactions.reviewed, true),
      inArray(
        transactions.merchantKey,
        getDb().select({ key: merchantRules.merchantKey }).from(merchantRules)
      )
    )
  );

/** 가게 이름이나 금액으로 찾는다. */
const matches = (q: string) => {
  const cents = parseCents(q);
  return or(
    ilike(transactions.description, `%${q.replace(/[\\%_]/g, '\\$&')}%`),
    // DB의 정수 범위를 넘는 숫자(전화번호 등)는 금액으로 보지 않는다.
    cents && Math.abs(cents) < 2 ** 31
      ? inArray(transactions.amountCents, [cents, -cents])
      : undefined
  )!;
};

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
    .select({
      id: categories.id,
      key: categories.key,
      name: categories.name,
      icon: categories.icon,
    })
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

export const countUnknown = async () => getDb().$count(transactions, unknown);
export const countDecided = async () => getDb().$count(transactions, isDecided());

const txColumns = {
  id: transactions.id,
  date: transactions.date,
  description: transactions.description,
  merchantKey: transactions.merchantKey,
  cents: transactions.amountCents,
  excluded: transactions.excluded,
  reviewed: transactions.reviewed,
  note: transactions.note,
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
  if (scope.q) where.push(matches(scope.q));
  return newestFirst(and(...where));
}

const newestFirst = async (where: SQL | undefined, limit = 5000) => {
  const rows = await selectTx()
    .where(where)
    .orderBy(desc(transactions.date), asc(transactions.description), asc(transactions.id))
    .limit(limit);
  return rows.map(withMixed);
};

export const listToReview = () => newestFirst(and(needsReview, isNull(transactions.note)), 500);
export const listUnknown = () => newestFirst(unknown);
export const listDecided = ({ q, limit }: { q?: string; limit: number }) =>
  newestFirst(and(isDecided(), q ? matches(q) : undefined), limit);

/** 무슨 거래인지 떠올리는 데 도움이 되는 다른 거래 */
export async function listClues(id: string) {
  const tx = await getTransaction(id);
  if (!tx) return { sameDay: [], sameShop: [] };
  const [sameDay, sameShop] = await Promise.all([
    newestFirst(and(eq(transactions.date, tx.date), ne(transactions.id, id)), 10),
    newestFirst(and(eq(transactions.merchantKey, tx.merchantKey), ne(transactions.id, id)), 5),
  ]);
  return { sameDay, sameShop };
}

export async function getTransaction(id: string) {
  const [row] = await selectTx().where(eq(transactions.id, id));
  return row ? withMixed(row) : null;
}

/** 한 번에 바꿀 수 있는 같은 가게의 다른 거래. 선물과 합계에서 뺀 거래는 넣지 않는다. */
export async function listSameShop(
  tx: { id: string; merchantKey: string; description: string },
  db: Pick<ReturnType<typeof getDb>, 'select'> = getDb()
) {
  if (isMixedMerchant(tx.description)) return [];
  const rows = await db
    .select({
      id: transactions.id,
      categoryId: transactions.categoryId,
      reviewed: transactions.reviewed,
      categoryKey: categories.key,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.merchantKey, tx.merchantKey),
        eq(transactions.excluded, false),
        ne(transactions.id, tx.id)
      )
    );
  return rows
    .filter((r) => !isManualCategory(r.categoryKey))
    .map(({ id, categoryId, reviewed }) => ({ id, categoryId, reviewed }));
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

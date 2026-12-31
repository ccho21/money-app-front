import 'server-only';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  min,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { itemsFor } from '@/lib/household';
import { isManualCategory, isMixedMerchant } from '@/lib/import/merchant';
import { parseCents } from '@/lib/money';
import type { Period } from '@/lib/month';
import { CYCLE, findRepeats } from '@/lib/repeats';
import { joinableWords, planJoin, readJoin, shopName } from '@/lib/shops';
import { getDb } from './db';
import {
  accounts,
  categories,
  merchantRules,
  monthlyItems,
  shopJoins,
  transactions,
} from './db/schema';

type Reader = Pick<ReturnType<typeof getDb>, 'select'>; // DB나 트랜잭션

export interface Scope {
  period?: Period; // 없으면 모든 날짜
  accountId?: string;
}

const inScope = ({ period, accountId }: Scope): SQL[] => [
  ...(period
    ? [gte(transactions.date, period.from), lte(transactions.date, period.to)]
    : []),
  ...(accountId ? [eq(transactions.accountId, accountId)] : []),
];

// "확인 필요" = 합계에 들어가는데 카테고리가 없는 거래
const needsReview = and(
  isNull(transactions.categoryId),
  eq(transactions.excluded, false)
);

// "확인할 거래" = 확인 필요 중에서 아직 미뤄두지 않은 것
const waiting = and(needsReview, isNull(transactions.note));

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

/** 가게 이름, 금액, 메모로 찾는다. */
const matches = (q: string) => {
  const cents = parseCents(q);
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  return or(
    ilike(transactions.description, text),
    ilike(transactions.note, text),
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

/** 카드와, 카드마다 저장된 거래의 첫 날짜와 마지막 날짜 */
export const listAccounts = () =>
  getDb()
    .select({
      id: accounts.id,
      name: accounts.name,
      first: min(transactions.date),
      last: max(transactions.date),
    })
    .from(accounts)
    .leftJoin(transactions, eq(transactions.accountId, accounts.id))
    .groupBy(accounts.id)
    .orderBy(asc(accounts.createdAt));

export const listCategories = () =>
  getDb()
    .select({
      id: categories.id,
      key: categories.key,
      name: categories.name,
      icon: categories.icon,
      reducible: categories.reducible,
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

/** 한 가게에서 달마다 쓴 돈. 최근 달부터. 합계에서 뺀 거래는 넣지 않는다. */
export async function spendingByMonth(merchantKey: string) {
  const month = sql<string>`substr(${transactions.date}::text, 1, 7)`;
  const rows = await getDb()
    .select({
      month,
      cents: sql<string>`sum(${transactions.amountCents})`,
      count: sql<string>`count(*)`,
    })
    .from(transactions)
    .where(and(eq(transactions.merchantKey, merchantKey), eq(transactions.excluded, false)))
    .groupBy(month)
    .orderBy(desc(month));
  return rows.map((r) => ({ month: r.month, cents: Number(r.cents), count: Number(r.count) }));
}

/** 사람이 합친 가게 */
export const listJoins = (db: Reader = getDb()) =>
  db
    .select({ words: shopJoins.words, name: shopJoins.name })
    .from(shopJoins)
    .orderBy(asc(shopJoins.name), asc(shopJoins.words));

const listBankNames = (db: Reader) =>
  db
    .select({ description: transactions.description, count: count() })
    .from(transactions)
    .groupBy(transactions.description);

/** 합칠 가게를 고르는 목록. id는 그 가게의 거래 하나다. 주소에 가게 이름을 담지 않으려고 쓴다. */
export const listShops = () =>
  getDb()
    .select({
      name: transactions.merchantKey,
      id: sql<string>`min(${transactions.id}::text)`,
      count: count(),
    })
    .from(transactions)
    .groupBy(transactions.merchantKey)
    .orderBy(asc(transactions.merchantKey));

/** 이 거래의 이름에 있는 단어와, 그 단어로 합치면 함께 묶일 다른 거래 수 */
export async function listJoinWords(tx: { description: string }) {
  const [names, joins] = await Promise.all([listBankNames(getDb()), listJoins()]);
  return joinableWords(tx.description, names, joins);
}

/** 고른 단어로(또는 고른 가게와) 합치면 어떻게 되는지. 화면과 저장이 같은 계산을 쓴다. */
export async function previewJoin(
  { id, picked, to }: { id: string; picked: number[]; to?: string },
  db: Reader = getDb()
) {
  const charge = async (id: string) =>
    (
      await db
        .select({ description: transactions.description, shop: transactions.merchantKey })
        .from(transactions)
        .where(eq(transactions.id, id))
    ).at(0);
  const tx = await charge(id);
  const target = to && (await charge(to));
  if (!tx || (to && !target)) return null;
  const join = readJoin(tx.description, picked, target ? target.shop : undefined);
  if (!join) return null;
  const { merchantKey, categoryId, excluded } = merchantRules;
  const rules = await db.select({ merchantKey, categoryId, excluded }).from(merchantRules);
  return planJoin(join, await listBankNames(db), await listJoins(db), rules);
}

export const listByBankName = (descriptions: string[]) =>
  newestFirst(inArray(transactions.description, descriptions));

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
  repeat: transactions.repeat,
  categoryId: transactions.categoryId,
  category: categories.name,
  categoryKey: categories.key,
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
  scope: Scope & { categoryId?: string; merchantKey?: string; q?: string }
) {
  const where = inScope(scope);
  if (scope.categoryId === 'none') where.push(needsReview!);
  else if (scope.categoryId) where.push(eq(transactions.categoryId, scope.categoryId));
  if (scope.merchantKey) where.push(eq(transactions.merchantKey, scope.merchantKey));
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

/** 확인할 거래와, 한 번에 함께 정할 수 있는 같은 가게의 다른 거래 수(sameShop) */
export async function listToReview() {
  const [items, shops] = await Promise.all([
    newestFirst(waiting, 500),
    getDb()
      .select({
        merchantKey: transactions.merchantKey,
        categoryKey: categories.key,
        count: sql<string>`count(*)`,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(eq(transactions.excluded, false))
      .groupBy(transactions.merchantKey, categories.key),
  ]);
  const counts = new Map<string, number>();
  for (const s of shops) {
    if (isManualCategory(s.categoryKey)) continue;
    counts.set(s.merchantKey, (counts.get(s.merchantKey) ?? 0) + Number(s.count));
  }
  return items.map((t) => ({
    ...t,
    sameShop: t.mixed ? 0 : Math.max(0, (counts.get(t.merchantKey) ?? 0) - 1),
  }));
}
export type ToReview = Awaited<ReturnType<typeof listToReview>>[number];

export const listWaiting = (q?: string) =>
  newestFirst(and(waiting, q ? matches(q) : undefined));
export const listUnknown = (q?: string) =>
  newestFirst(and(unknown, q ? matches(q) : undefined));
export const listDecided = ({ q, limit }: { q?: string; limit: number }) =>
  newestFirst(and(isDecided(), q ? matches(q) : undefined), limit);

/** 중복 결제인지 물어볼 거래. 나눈 거래의 조각(importKey 없음)은 뺀다. */
export async function listRepeats() {
  const other = alias(transactions, 'other');
  const near = getDb()
    .select({ id: other.id })
    .from(other)
    .where(
      and(
        eq(other.merchantKey, transactions.merchantKey),
        eq(other.amountCents, transactions.amountCents),
        eq(other.excluded, false),
        ne(other.id, transactions.id),
        sql`abs(${other.date} - ${transactions.date}) <= ${CYCLE}`
      )
    );
  const charges = await selectTx().where(
    and(
      eq(transactions.excluded, false),
      gt(transactions.amountCents, 0),
      isNotNull(transactions.importKey),
      or(eq(transactions.repeat, 'normal'), exists(near))
    )
  );
  return findRepeats(charges);
}

/** 중복이라 합계에서 뺀 거래와, 그 뒤에 같은 가게에서 들어온 같은 금액의 환불 */
export async function listRefunds() {
  const waiting = await selectTx()
    .where(and(eq(transactions.repeat, 'waiting'), eq(transactions.excluded, true)))
    .orderBy(asc(transactions.date), asc(transactions.id));
  if (waiting.length === 0) return [];
  const credits = await selectTx()
    .where(
      and(
        eq(transactions.excluded, false),
        lt(transactions.amountCents, 0),
        inArray(transactions.merchantKey, waiting.map((t) => t.merchantKey))
      )
    )
    .orderBy(asc(transactions.date), asc(transactions.id));
  return waiting.map((t) => {
    const at = credits.findIndex(
      (r) => r.merchantKey === t.merchantKey && r.cents === -t.cents && r.date >= t.date
    );
    return { ...t, refund: at < 0 ? null : credits.splice(at, 1)[0] }; // 환불 하나는 한 번만 쓴다
  });
}

/** 중복 결제인지 이미 답한 거래 */
export const listAnsweredRepeats = () =>
  newestFirst(
    and(
      gt(transactions.amountCents, 0),
      or(
        eq(transactions.repeat, 'normal'),
        and(eq(transactions.repeat, 'refunded'), eq(transactions.excluded, true))
      )
    )
  );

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
  db: Reader = getDb()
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

/** 한 달 살림에서 이 달에 나올 월급과 카드 밖 지출 */
export async function listItems(month: string) {
  const rows = await getDb()
    .select(itemColumns)
    .from(monthlyItems)
    .where(
      or(
        eq(monthlyItems.month, month),
        and(eq(monthlyItems.everyMonth, true), lt(monthlyItems.month, month))
      )
    );
  return itemsFor(rows, month);
}

export const itemColumns = {
  seriesId: monthlyItems.seriesId,
  month: monthlyItems.month,
  everyMonth: monthlyItems.everyMonth,
  type: monthlyItems.type,
  name: monthlyItems.name,
  cents: monthlyItems.amountCents,
  payday: monthlyItems.payday,
};

/** 자동 분류 규칙. 합친 가게에 가려진 옛 이름의 규칙은 되돌릴 때 다시 쓰려고 남겨두고, 보여주지 않는다. */
export async function listRules() {
  const [rules, joins] = await Promise.all([
    getDb()
      .select({
        merchantKey: merchantRules.merchantKey,
        excluded: merchantRules.excluded,
        category: categories.name,
      })
      .from(merchantRules)
      .leftJoin(categories, eq(categories.id, merchantRules.categoryId))
      .orderBy(asc(merchantRules.merchantKey)),
    listJoins(),
  ]);
  return rules.filter((r) => shopName(r.merchantKey, joins) === r.merchantKey);
}

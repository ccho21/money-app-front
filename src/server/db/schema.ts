import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// 가족 공용 가계부: 허용된 사용자는 모두 같은 카드, 카테고리, 거래를 본다.
// 모든 테이블에 enableRLS()를 붙인다. 앱은 DB 소유자로 접속해 영향이 없고, Supabase Data API로는 읽을 수 없다.

export const accountType = pgEnum('account_type', ['CASH', 'BANK', 'CARD']);
export const categoryType = pgEnum('category_type', ['income', 'expense']);
export const transactionType = pgEnum('transaction_type', [
  'income',
  'expense',
  'transfer',
]);

// 중복 결제인지 물어본 답: 정상, 중복이라 환불을 기다림, 환불까지 끝남
export const repeatAnswer = pgEnum('repeat_answer', ['normal', 'waiting', 'refunded']);

const createdAt = timestamp('created_at', { withTimezone: true })
  .notNull()
  .defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(), // 항상 소문자로 저장
  name: text('name'),
  timezone: text('timezone').notNull().default('America/Toronto'),
  createdAt,
}).enableRLS();

export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  type: accountType('type').notNull(),
  color: text('color'),
  description: text('description'),
  createdAt,
}).enableRLS();

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: text('key').unique(), // 기본 카테고리의 고정 이름표. 직접 만든 카테고리는 null
  name: text('name').notNull().unique(),
  type: categoryType('type').notNull(),
  icon: text('icon').notNull(),
  color: text('color'),
  sortOrder: integer('sort_order').notNull().default(0),
  reducible: boolean('reducible').notNull().default(false), // "줄일 수 있는 지출"로 모아 본다
  createdAt,
}).enableRLS();

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: transactionType('type').notNull(),
    amountCents: integer('amount_cents').notNull(), // $45.10 = 4510, 환불은 음수
    date: date('date', { mode: 'string' }).notNull(), // YYYY-MM-DD, 시간대 없음
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    // null이면 "확인 필요"
    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    description: text('description').notNull(), // 카드 내역에 찍힌 그대로
    merchantKey: text('merchant_key').notNull(), // 가게 이름. description과 shop_joins로 다시 계산할 수 있다
    note: text('note'),
    excluded: boolean('excluded').notNull().default(false), // 합계에서 제외 (카드 대금 납부 등)
    reviewed: boolean('reviewed').notNull().default(false), // 사람이 직접 분류함
    repeat: repeatAnswer('repeat'), // 중복 결제인지 답한 거래. 환불된 거래도 refunded. 없으면 null
    importKey: text('import_key').unique(), // 같은 거래를 두 번 저장하지 않기 위한 값
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt,
  },
  (t) => [
    index('transactions_date_idx').on(t.date),
    index('transactions_account_idx').on(t.accountId),
    index('transactions_category_idx').on(t.categoryId),
    index('transactions_merchant_idx').on(t.merchantKey),
  ]
).enableRLS();

/**
 * 한 달 살림: 월급과 카드 밖 지출. 카드 거래와 섞이지 않게 따로 둔다.
 * 어느 달에 무엇이 나오는지는 lib/household.ts의 itemsFor가 정한다.
 */
export const monthlyItems = pgTable(
  'monthly_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    seriesId: uuid('series_id').notNull().defaultRandom(), // 같은 항목의 줄은 같은 값
    month: text('month').notNull(), // YYYY-MM
    everyMonth: boolean('every_month').notNull().default(false), // month부터 계속. 아니면 month에만
    type: categoryType('type').notNull(), // income = 번 돈, expense = 카드 밖 지출
    name: text('name').notNull(),
    amountCents: integer('amount_cents').notNull(), // 번 돈도 지출도 양수. 0이면 그때는 없는 항목
    payday: date('payday', { mode: 'string' }), // 2주마다 받는 월급이면 월급날 하루, 아니면 없음
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt,
  },
  (t) => [index('monthly_items_month_idx').on(t.month)]
).enableRLS();

/** 사람이 합친 가게. 이름에 words의 단어가 모두 있으면 name으로 본다. 계산은 lib/shops.ts가 한다. */
export const shopJoins = pgTable('shop_joins', {
  words: text('words').primaryKey(),
  name: text('name').notNull(),
  createdBy: uuid('created_by').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt,
}).enableRLS();

/** 한 번 고친 가맹점을 다음부터 자동으로 분류하는 규칙 */
export const merchantRules = pgTable('merchant_rules', {
  merchantKey: text('merchant_key').primaryKey(),
  categoryId: uuid('category_id').references(() => categories.id, {
    onDelete: 'cascade',
  }),
  excluded: boolean('excluded').notNull().default(false),
  createdAt,
}).enableRLS();

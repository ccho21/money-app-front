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

export const accountType = pgEnum('account_type', ['CASH', 'BANK', 'CARD']);
export const categoryType = pgEnum('category_type', ['income', 'expense']);
export const transactionType = pgEnum('transaction_type', [
  'income',
  'expense',
  'transfer',
]);

const createdAt = timestamp('created_at', { withTimezone: true })
  .notNull()
  .defaultNow();

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(), // 항상 소문자로 저장
  name: text('name'),
  timezone: text('timezone').notNull().default('America/Toronto'),
  createdAt,
});

export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  type: accountType('type').notNull(),
  color: text('color'),
  description: text('description'),
  createdAt,
});

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  type: categoryType('type').notNull(),
  icon: text('icon').notNull(),
  color: text('color'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt,
});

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
    description: text('description').notNull(), // 가맹점 이름
    note: text('note'),
    excluded: boolean('excluded').notNull().default(false), // 합계에서 제외 (카드 대금 납부 등)
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt,
  },
  (t) => [
    index('transactions_date_idx').on(t.date),
    index('transactions_account_idx').on(t.accountId),
    index('transactions_category_idx').on(t.categoryId),
  ]
);

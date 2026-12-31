# 가계 지출 정리

카드사 CSV를 올리면 거래를 카테고리별로 정리해 주는 가족용 앱.
Next.js + PostgreSQL(Drizzle) + Google 로그인(NextAuth).

## 처음 실행하기

1. PostgreSQL DB를 하나 만든다 (Neon, Supabase, 로컬 모두 가능).
2. Google Cloud Console에서 OAuth 클라이언트(웹)를 만들고 Redirect URI에
   `http://localhost:3000/api/auth/callback/google`을 넣는다.
3. `.env.example`을 `.env.local`로 복사해서 값을 채운다.
4. 실행한다.

```bash
npm install
npm run db:migrate
npm run dev
```

## 구조

- `src/lib/import`: CSV 읽기(`statement.ts`), 가맹점 이름 정리와 자동 분류(`merchant.ts`)
- `src/server`: 로그인, DB, 조회(`data.ts`), 저장(`actions.ts`)
- `src/server/lock.ts`, `src/middleware.ts`: 로그인 확인과 기기별 앱 잠금(Face ID, 지문)
- `src/app/(app)`: 홈, 한 달 살림, 확인 필요, CSV 올리기, 내역, 설정
- `drizzle`: DB 마이그레이션. `schema.ts`를 고친 뒤 `npm run db:generate`로 만든다.

금액은 센트 단위 정수로 저장한다. 지출은 양수, 환불은 음수다.
실제 카드 CSV는 저장소에 올리지 않는다.

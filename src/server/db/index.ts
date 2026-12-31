import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

type Db = NodePgDatabase<typeof schema>;

// dev 서버가 다시 로드돼도 연결을 재사용한다.
const globalForDb = globalThis as unknown as { db?: Db };

export function getDb(): Db {
  if (!globalForDb.db) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    const pool = new Pool({ connectionString, max: 5 });
    // 쉬던 연결이 끊겨도 서버가 멈추지 않게 한다. 다음 조회 때 새로 연결한다.
    pool.on('error', (e) => console.error('DB connection dropped:', e.message));
    globalForDb.db = drizzle(pool, { schema });
  }
  return globalForDb.db;
}

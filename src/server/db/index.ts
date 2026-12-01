import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL 환경 변수가 설정되지 않았습니다');
}

// 개발 서버의 HMR이 모듈을 다시 불러와도 커넥션 풀을 새로 만들지 않도록 재사용한다.
const globalForDb = globalThis as typeof globalThis & {
  postgresClient?: postgres.Sql;
};

const client = globalForDb.postgresClient ?? postgres(connectionString);

if (process.env.NODE_ENV !== 'production') {
  globalForDb.postgresClient = client;
}

export const db = drizzle(client, { schema });

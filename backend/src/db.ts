import pg from 'pg';
import { config } from './config.ts';

export type Queryable = pg.Pool | pg.PoolClient;

// S-13: 세션 타임존은 항상 UTC
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  options: '-c TimeZone=UTC',
});

// 메시지에 접속 정보가 섞일 수 있어 로그에는 에러 이름만 남긴다.
pool.on('error', (err) => {
  console.error(JSON.stringify({ type: 'db_error', message: err.name }));
});

export async function withTransaction<T>(fn: (tx: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

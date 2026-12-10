// S-12: migrations/NNN_*.sql 중 미적용 파일을 번호순으로 파일당 한 트랜잭션씩 적용하고 schema_migrations에 기록한다.
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { config } from '../src/config.ts';

const dir = new URL('../migrations/', import.meta.url);
const client = new pg.Client({ connectionString: config.databaseUrl });

try {
  await client.connect();
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now())`);
  const { rows } = await client.query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.version));
  const files = (await readdir(dir)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();

  let count = 0;
  for (const file of files) {
    const version = file.slice(0, -'.sql'.length);
    if (applied.has(version)) continue;
    const sql = await readFile(new URL(file, dir), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`${file} 적용 실패, 롤백함: ${(err as Error).message}`, { cause: err });
    }
    console.log(`applied ${file}`);
    count++;
  }
  console.log(`마이그레이션 ${count}건 적용`);
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}

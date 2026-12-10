// 개발 DB 전용: `drop` = public 스키마 삭제·재생성, `seed` = scripts/seed.sql 실행. 운영에서는 거부한다(데이터 손실 방지).
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { config } from '../src/config.ts';

const command = process.argv[2];
if (config.isProduction) {
  console.error('NODE_ENV=production 에서는 dev-db를 실행하지 않습니다');
  process.exit(1);
}
if (command !== 'drop' && command !== 'seed') {
  console.error('사용법: node scripts/dev-db.ts <drop|seed>');
  process.exit(1);
}

const sql =
  command === 'drop'
    ? 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
    : await readFile(new URL('./seed.sql', import.meta.url), 'utf8');

const client = new pg.Client({ connectionString: config.databaseUrl });
try {
  await client.connect();
  await client.query(sql);
  console.log(`dev-db ${command} 완료`);
} catch (err) {
  console.error(`dev-db ${command} 실패: ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}

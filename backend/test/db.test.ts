import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { pool, withTransaction } from '../src/db.ts';
import type { Queryable } from '../src/db.ts';
import { uniqueLoginId } from './api/helpers.ts';

async function userExists(loginId: string): Promise<boolean> {
  const { rows } = await pool.query('SELECT 1 FROM users WHERE login_id = $1', [loginId]);
  return rows.length === 1;
}

const insertUser = (db: Queryable, loginId: string) =>
  db.query("INSERT INTO users (login_id, password_hash, display_name) VALUES ($1, 'x', 'x')", [
    loginId,
  ]);

describe('BE-01 DB', () => {
  after(async () => {
    await pool.end();
  });

  it('S-13 DB 세션 타임존은 UTC', async () => {
    const { rows } = await pool.query('SHOW TimeZone');
    assert.equal(rows[0].TimeZone, 'UTC');

    // 트랜잭션 안에서도 같다.
    const inTx = await withTransaction(async (tx) => (await tx.query('SHOW TimeZone')).rows[0]);
    assert.equal(inTx.TimeZone, 'UTC');
  });

  it('L-03 withTransaction은 성공 시 커밋하고 반환값을 돌려준다', async () => {
    const loginId = uniqueLoginId();
    const result = await withTransaction(async (tx) => {
      await insertUser(tx, loginId);
      return 'done';
    });
    assert.equal(result, 'done');
    assert.equal(await userExists(loginId), true);
  });

  it('L-03 withTransaction은 예외 시 롤백하고 같은 예외를 다시 던진다', async () => {
    const loginId = uniqueLoginId();
    const boom = new Error('boom');
    await assert.rejects(
      withTransaction(async (tx) => {
        await insertUser(tx, loginId);
        throw boom;
      }),
      (err) => err === boom,
    );
    assert.equal(await userExists(loginId), false);
  });

  it('L-03 withTransaction은 DB 오류로 실패해도 롤백하고 커넥션을 반납한다', async () => {
    const loginId = uniqueLoginId();
    await assert.rejects(
      withTransaction(async (tx) => {
        await insertUser(tx, loginId);
        await insertUser(tx, loginId); // login_id UNIQUE 위반
      }),
    );
    assert.equal(await userExists(loginId), false);

    // 실패를 풀 크기(기본 10)보다 많이 반복해도 커넥션이 새지 않아 다음 호출이 막히지 않는다.
    for (let i = 0; i < 12; i++) {
      await assert.rejects(
        withTransaction(async () => {
          throw new Error('again');
        }),
      );
    }
    assert.equal(await withTransaction(async () => 1), 1);
  });
});

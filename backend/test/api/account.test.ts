import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { pool } from '../../src/db.ts';
import {
  api,
  approveShare,
  auth,
  categoryIdByName,
  createSchedule,
  getRefreshCookie,
  insertShare,
  kstDate,
  requestShare,
  signupUser,
  startServer,
} from './helpers.ts';
import type { SignedUpUser, TestServer } from './helpers.ts';

const ACCOUNT = '/api/v1/account';
const SIGNUP = '/api/v1/auth/signup';
const LOGIN = '/api/v1/auth/login';
const REFRESH = '/api/v1/auth/refresh';
const SHARES = '/api/v1/share-requests';
const SCHEDULES = '/api/v1/schedules';
const CATEGORIES = '/api/v1/categories';

async function count(sql: string, params: unknown[]): Promise<number> {
  const { rows } = await pool.query(sql, params);
  return Number(rows[0].count);
}

async function statusOf(id: string): Promise<string> {
  const { rows } = await pool.query('SELECT status FROM share_requests WHERE id = $1', [id]);
  return rows[0].status;
}

describe('BE-14 회원 탈퇴 API', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  const withdraw = (user: SignedUpUser) =>
    api(server, ACCOUNT, { method: 'DELETE', token: user.accessToken });

  async function addCategory(user: SignedUpUser, name: string): Promise<string> {
    const res = await api(server, CATEGORIES, { body: { name }, token: user.accessToken });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.id;
  }

  /**
   * B가 탈퇴하기 전 상태를 만든다.
   * A→B 승인(B 공유자 APPROVED) · D→B 요청(B 공유자 REQUESTED) ·
   * B→C 승인(B 구독자 APPROVED) · B→E 요청(B 구독자 REQUESTED) · 미리 STOPPED인 A→B 1건.
   */
  async function scenario() {
    const [a, b, c, d, e] = await Promise.all(
      ['에이', '비', '씨', '디', '이'].map((displayName) => signupUser(server, { displayName })),
    );
    const [A, B, C, D, E] = [a!, b!, c!, d!, e!];
    const family = await addCategory(B, '가족');
    const work = await addCategory(B, '업무');
    const day = kstDate(2);
    await createSchedule(server, B, {
      title: '가족 모임',
      startDate: day,
      endDate: day,
      categoryId: family,
    });
    await createSchedule(server, B, {
      title: '출장',
      startDate: day,
      endDate: day,
      categoryId: work,
    });
    await createSchedule(server, A, { title: '에이 일정', startDate: day, endDate: day });

    const aToB = await requestShare(server, A, B);
    await approveShare(server, B, aToB, [family]);
    const dToB = await requestShare(server, D, B);
    const bToC = await requestShare(server, B, C);
    await approveShare(server, C, bToC, [await categoryIdByName(C, '기본')]);
    const bToE = await requestShare(server, B, E);
    const oldStopped = await insertShare(A.user.id, B.user.id, [family], 'STOPPED');
    const { rows } = await pool.query(
      'SELECT message, decided_at FROM share_requests WHERE id = $1',
      [oldStopped],
    );
    return { A, B, C, D, E, family, aToB, dToB, bToC, bToE, oldStopped, oldRow: rows[0] };
  }

  const titles = (rows: Array<{ title: string }>): string[] => rows.map((r) => r.title).sort();

  it('BR-45 탈퇴하면 204·본문 없음·Max-Age=0 쿠키, B의 schedules·categories·refresh_tokens·sharer_id=B인 공유 카테고리 행이 0건, withdrawn_at 채워짐·password_hash·display_name NULL·login_id 유지 (SC-03 R1)', async () => {
    const { B } = await scenario();
    const id = B.user.id;
    assert.equal(await count('SELECT count(*) FROM schedules WHERE owner_id = $1', [id]), 2);

    const res = await withdraw(B);
    assert.equal(res.status, 204, JSON.stringify(res.body));
    assert.equal(res.body, null);
    const cookie = getRefreshCookie(res.headers);
    assert.ok(cookie);
    assert.equal(cookie.value, '');
    assert.match(cookie.raw, /Max-Age=0/i);
    assert.match(cookie.raw, /;\s*Path=\/api\/v1\/auth(;|$)/i);

    for (const table of ['schedules', 'categories']) {
      assert.equal(await count(`SELECT count(*) FROM ${table} WHERE owner_id = $1`, [id]), 0);
    }
    assert.equal(await count('SELECT count(*) FROM refresh_tokens WHERE user_id = $1', [id]), 0);
    assert.equal(
      await count('SELECT count(*) FROM share_request_categories WHERE sharer_id = $1', [id]),
      0,
    );
    const { rows } = await pool.query(
      'SELECT login_id, password_hash, display_name, withdrawn_at FROM users WHERE id = $1',
      [id],
    );
    assert.equal(rows[0].login_id, B.loginId);
    assert.equal(rows[0].password_hash, null);
    assert.equal(rows[0].display_name, null);
    assert.notEqual(rows[0].withdrawn_at, null);
  });

  it('BR-45 A·C의 목록·카테고리에 B 데이터가 없고 공유 요청이 STOPPED·REJECTED·UNSUBSCRIBED·CANCELED, 기존 종료 행과 메시지는 그대로 (SC-03 R2, EQ-09)', async () => {
    const s = await scenario();
    const aBefore = await api(server, SCHEDULES, auth(s.A));
    assert.deepEqual(titles(aBefore.body.schedules), ['가족 모임', '에이 일정']);
    const aCatsBefore = await api(server, CATEGORIES, auth(s.A));
    assert.ok(aCatsBefore.body.categories.some((c: { isMine: boolean }) => !c.isMine));

    assert.equal((await withdraw(s.B)).status, 204);

    const aSchedules = await api(server, SCHEDULES, auth(s.A));
    assert.deepEqual(titles(aSchedules.body.schedules), ['에이 일정']);
    for (const user of [s.A, s.C]) {
      const cats = await api(server, CATEGORIES, auth(user));
      assert.equal(cats.status, 200);
      assert.ok(
        cats.body.categories.every((c: { isMine: boolean }) => c.isMine),
        '공유받은 카테고리가 남아 있다',
      );
      assert.ok(!JSON.stringify(cats.body).includes('가족'));
    }

    assert.equal(await statusOf(s.aToB), 'STOPPED');
    assert.equal(await statusOf(s.dToB), 'REJECTED');
    assert.equal(await statusOf(s.bToC), 'UNSUBSCRIBED');
    assert.equal(await statusOf(s.bToE), 'CANCELED');

    // 이미 종료된 행과 메시지는 그대로
    const { rows } = await pool.query(
      'SELECT status, message, decided_at FROM share_requests WHERE id = $1',
      [s.oldStopped],
    );
    assert.equal(rows[0].status, 'STOPPED');
    assert.equal(rows[0].message, s.oldRow.message);
    assert.equal(rows[0].decided_at.getTime(), s.oldRow.decided_at.getTime());
    const { rows: msgs } = await pool.query(
      'SELECT count(*) FROM share_requests WHERE id = ANY($1) AND message IS NOT NULL',
      [[s.aToB, s.dToB, s.bToC, s.bToE]],
    );
    assert.equal(Number(msgs[0].count), 4);
    // 진행 중인 공유가 하나도 남지 않는다
    assert.equal(
      await count(
        `SELECT count(*) FROM share_requests
          WHERE (subscriber_id = $1 OR sharer_id = $1) AND status IN ('REQUESTED', 'APPROVED')`,
        [s.B.user.id],
      ),
      0,
    );
  });

  it('NFR-16 B의 이전 Refresh Token 재발급 401, userb 로그인 401 (SC-03 R3)', async () => {
    const { B } = await scenario();
    assert.equal((await withdraw(B)).status, 204);

    const refresh = await api(server, REFRESH, { method: 'POST', cookie: B.refreshCookie! });
    assert.equal(refresh.status, 401);
    assert.equal(refresh.body.error.code, 'AUTH_REFRESH_INVALID');
    const login = await api(server, LOGIN, { body: { loginId: B.loginId, password: B.password } });
    assert.equal(login.status, 401);
    assert.equal(login.body.error.code, 'AUTH_INVALID_CREDENTIALS');
  });

  it('BR-44 A가 B 아이디로 공유 요청하면 404 USER_NOT_FOUND, 같은 아이디로 재가입 409 (SC-03 R4, EQ-02)', async () => {
    const { A, B } = await scenario();
    assert.equal((await withdraw(B)).status, 204);

    const share = await api(server, SHARES, {
      body: { loginId: B.loginId, message: '다시 봐요' },
      token: A.accessToken,
    });
    assert.equal(share.status, 404);
    assert.equal(share.body.error.code, 'USER_NOT_FOUND');

    const signup = await api(server, SIGNUP, {
      body: { loginId: B.loginId, password: 'password-1234', displayName: '새비' },
    });
    assert.equal(signup.status, 409);
    assert.equal(signup.body.error.code, 'USER_LOGIN_ID_TAKEN');
  });

  it('K-09 같은 Access Token으로 다시 탈퇴하면 401, 토큰 없음 401, X-Timezone 없음 400', async () => {
    const user = await signupUser(server);
    const noZone = await api(server, ACCOUNT, {
      method: 'DELETE',
      token: user.accessToken,
      timeZone: null,
    });
    assert.equal(noZone.status, 400);
    assert.equal(noZone.body.error.code, 'TIMEZONE_INVALID');
    const noToken = await api(server, ACCOUNT, { method: 'DELETE' });
    assert.equal(noToken.status, 401);
    assert.equal(noToken.body.error.code, 'AUTH_REQUIRED');
    // 실패한 요청은 아무것도 지우지 않는다
    const { rows } = await pool.query('SELECT withdrawn_at FROM users WHERE id = $1', [
      user.user.id,
    ]);
    assert.equal(rows[0].withdrawn_at, null);

    assert.equal((await withdraw(user)).status, 204);
    const again = await withdraw(user);
    assert.equal(again.status, 401);
    assert.equal(again.body.error.code, 'AUTH_REQUIRED');
  });
});

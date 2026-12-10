import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { pool } from '../../src/db.ts';
import {
  api,
  approveShare,
  auth,
  categoryIdByName,
  createSchedule,
  kstDate,
  requestShare,
  signupUser,
  startServer,
  uniqueLoginId,
} from './helpers.ts';
import type { SignedUpUser, TestServer } from './helpers.ts';

const SHARES = '/api/v1/share-requests';
const CATEGORIES = '/api/v1/categories';
const SCHEDULES = '/api/v1/schedules';
const OCCURRENCES = '/api/v1/occurrences';
const MISSING_ID = '00000000-0000-7000-8000-ffffffffffff';

interface ShareItem {
  id: string;
  role: string;
  status: string;
  counterpart: { id: string; loginId: string; displayName: string | null };
}

interface ShareRow {
  status: string;
  decided_at: Date | null;
}

async function shareRow(id: string): Promise<ShareRow> {
  const { rows } = await pool.query('SELECT status, decided_at FROM share_requests WHERE id = $1', [
    id,
  ]);
  return rows[0];
}

async function countSharedCategories(id: string): Promise<number> {
  const { rows } = await pool.query(
    'SELECT count(*) FROM share_request_categories WHERE share_request_id = $1',
    [id],
  );
  return Number(rows[0].count);
}

/** 구독자(subscriber)가 만든 요청 수 */
async function countRequestsBy(userId: string): Promise<number> {
  const { rows } = await pool.query(
    'SELECT count(*) FROM share_requests WHERE subscriber_id = $1',
    [userId],
  );
  return Number(rows[0].count);
}

describe('BE-09 공유 요청 API', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  async function addCategory(user: SignedUpUser, name: string): Promise<string> {
    const res = await api(server, CATEGORIES, { body: { name }, token: user.accessToken });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.id;
  }

  async function list(user: SignedUpUser): Promise<ShareItem[]> {
    const res = await api(server, SHARES, auth(user));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.shareRequests;
  }

  async function post(
    user: SignedUpUser,
    id: string,
    action: 'approve' | 'reject' | 'stop' | 'unsubscribe' | 'cancel',
    body?: unknown,
  ): ReturnType<typeof api> {
    return api(server, `${SHARES}/${id}/${action}`, {
      method: 'POST',
      body,
      token: user.accessToken,
    });
  }

  async function createWithMessage(
    subscriber: SignedUpUser,
    sharer: SignedUpUser,
    message: unknown,
  ): ReturnType<typeof api> {
    return api(server, SHARES, {
      body: { loginId: sharer.loginId, message },
      token: subscriber.accessToken,
    });
  }

  it('SC-15 R1 A가 B에게 요청하면 201 REQUESTED이고 A의 목록에 SUBSCRIBER로 1건, B의 목록에 SHARER로 보인다 (PA-09)', async () => {
    const a = await signupUser(server, { displayName: '에이' });
    const b = await signupUser(server, { displayName: '비' });
    const res = await createWithMessage(a, b, '같이 봐요');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.status, 'REQUESTED');
    assert.equal(res.body.role, 'SUBSCRIBER');
    assert.equal(res.body.message, '같이 봐요');
    assert.deepEqual(res.body.counterpart, {
      id: b.user.id,
      loginId: b.loginId,
      displayName: '비',
    });
    assert.deepEqual(res.body.sharedCategories, []);
    assert.equal(res.body.decidedAt, null);

    const aList = await list(a);
    assert.equal(aList.length, 1);
    assert.equal(aList[0]!.id, res.body.id);
    assert.equal(aList[0]!.role, 'SUBSCRIBER');

    const bList = await list(b);
    assert.equal(bList.length, 1);
    assert.equal(bList[0]!.id, res.body.id);
    assert.equal(bList[0]!.role, 'SHARER');
    assert.equal(bList[0]!.status, 'REQUESTED');
    assert.deepEqual(bList[0]!.counterpart, {
      id: a.user.id,
      loginId: a.loginId,
      displayName: '에이',
    });
  });

  it('BR-16 본인 아이디로 요청하면 400 SHARE_REQUEST_SELF이고 요청이 생기지 않는다 (SC-15 E1)', async () => {
    const a = await signupUser(server);
    const res = await createWithMessage(a, a, '나에게');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'SHARE_REQUEST_SELF');
    assert.equal(await countRequestsBy(a.user.id), 0);
    assert.deepEqual(await list(a), []);
  });

  it('BR-44 대소문자만 다른 아이디·앞부분만 같은 아이디·없는 아이디·탈퇴한 아이디는 404 USER_NOT_FOUND이고 응답에 사용자 정보가 없다 (SC-15 E2·R3)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server, { displayName: '비밀이름' });
    const d = await signupUser(server, { displayName: '탈퇴자' });
    await pool.query(
      'UPDATE users SET withdrawn_at = now(), password_hash = NULL, display_name = NULL WHERE id = $1',
      [d.user.id],
    );
    const loginIds = [b.loginId.toUpperCase(), b.loginId.slice(0, -1), uniqueLoginId(), d.loginId];
    for (const loginId of loginIds) {
      const res = await api(server, SHARES, {
        body: { loginId, message: '요청' },
        token: a.accessToken,
      });
      assert.equal(res.status, 404, loginId);
      assert.equal(res.body.error.code, 'USER_NOT_FOUND', loginId);
      assert.deepEqual(Object.keys(res.body), ['error'], loginId);
      assert.ok(!JSON.stringify(res.body).includes('비밀이름'), loginId);
    }
    assert.equal(await countRequestsBy(a.user.id), 0);
  });

  it("BR-15b 메시지가 ''·공백만·200자를 넘거나 누락되면 400 VALIDATION_ERROR이고 요청이 생기지 않는다 (SC-15 E3)", async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const cases: Array<[string, unknown]> = [
      ["''", ''],
      ['공백만', '   '],
      ['줄바꿈·탭만', '\n\t \n'],
      ['201자', '가'.repeat(201)],
      ['이모지 201자', '😀'.repeat(201)],
      ['누락', undefined],
      ['숫자', 123],
    ];
    for (const [label, message] of cases) {
      const res = await createWithMessage(a, b, message);
      assert.equal(res.status, 400, `${label}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', label);
    }
    const noLoginId = await api(server, SHARES, {
      body: { message: '요청' },
      token: a.accessToken,
    });
    assert.equal(noLoginId.status, 400);
    assert.equal(noLoginId.body.error.code, 'VALIDATION_ERROR');
    assert.equal(await countRequestsBy(a.user.id), 0);
  });

  it('PA-14 이모지·한글을 섞은 정확히 200자 메시지는 201이다', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const message = '😀'.repeat(100) + '가'.repeat(100);
    assert.equal(message.length, 300); // UTF-16 길이는 300, 코드 포인트는 200
    const res = await createWithMessage(a, b, message);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.message, message);
  });

  it('BR-17 같은 상대에게 진행 중인 요청이 있으면 409 SHARE_REQUEST_DUPLICATE이고 거절된 뒤에는 다시 요청할 수 있다 (SC-15 E4·R2, BR-41)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const first = await requestShare(server, a, b);

    const dup = await createWithMessage(a, b, '또 요청');
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'SHARE_REQUEST_DUPLICATE');
    assert.equal(await countRequestsBy(a.user.id), 1);

    const rejected = await post(b, first, 'reject');
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    assert.equal(rejected.body.status, 'REJECTED');

    const second = await requestShare(server, a, b, '다시 부탁해요');
    assert.notEqual(second, first);
    assert.equal(await countRequestsBy(a.user.id), 2);
  });

  it('BR-18b 빈 sharedCategoryIds로 승인하면 400이고 REQUESTED가 유지된다 (SC-16 E1·R4)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const id = await requestShare(server, a, b);

    const bodies: Array<[string, unknown]> = [
      ['빈 배열', { sharedCategoryIds: [] }],
      ['누락', {}],
      ['중복', { sharedCategoryIds: [family, family] }],
      ['uuid 아님', { sharedCategoryIds: ['abc'] }],
    ];
    for (const [label, body] of bodies) {
      const res = await post(b, id, 'approve', body);
      assert.equal(res.status, 400, `${label}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', label);
    }
    const row = await shareRow(id);
    assert.equal(row.status, 'REQUESTED');
    assert.equal(row.decided_at, null);
    assert.equal(await countSharedCategories(id), 0);
  });

  it('BR-18a 다른 사용자의 카테고리 ID가 섞이면 400 SHARE_CATEGORY_INVALID이고 아무것도 바뀌지 않는다', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const aHobby = await addCategory(a, '취미');
    const id = await requestShare(server, a, b);

    for (const ids of [[family, aHobby], [aHobby], [family, MISSING_ID]]) {
      const res = await post(b, id, 'approve', { sharedCategoryIds: ids });
      assert.equal(res.status, 400, JSON.stringify(ids));
      assert.equal(res.body.error.code, 'SHARE_CATEGORY_INVALID');
    }
    const row = await shareRow(id);
    assert.equal(row.status, 'REQUESTED');
    assert.equal(row.decided_at, null);
    assert.equal(await countSharedCategories(id), 0);
  });

  it("D-5 구독자가 자기 요청을 승인하면 404, 공유자가 '가족'으로 승인하면 200 APPROVED이고 decided_at이 기록된다 (SC-16 R2)", async () => {
    const a = await signupUser(server, { displayName: '에이' });
    const b = await signupUser(server, { displayName: '비' });
    const family = await addCategory(b, '가족');
    const aOwn = await categoryIdByName(a, '기본');
    const id = await requestShare(server, a, b);

    const bySubscriber = await post(a, id, 'approve', { sharedCategoryIds: [aOwn] });
    assert.equal(bySubscriber.status, 404);
    assert.equal(bySubscriber.body.error.code, 'SHARE_REQUEST_NOT_FOUND');
    const missing = await post(b, MISSING_ID, 'approve', { sharedCategoryIds: [family] });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'SHARE_REQUEST_NOT_FOUND');
    assert.equal((await shareRow(id)).status, 'REQUESTED');

    const ok = await post(b, id, 'approve', { sharedCategoryIds: [family] });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.status, 'APPROVED');
    assert.equal(ok.body.role, 'SHARER');
    assert.equal(typeof ok.body.decidedAt, 'string');
    assert.deepEqual(ok.body.sharedCategories, [{ id: family, name: '가족' }]);
    assert.deepEqual(ok.body.counterpart.id, a.user.id);

    const row = await shareRow(id);
    assert.equal(row.status, 'APPROVED');
    assert.notEqual(row.decided_at, null);
    assert.equal(await countSharedCategories(id), 1);
  });

  it('BR-41 거절된 요청을 다시 승인하면 409 SHARE_REQUEST_INVALID_STATE (SC-16 R3)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const id = await requestShare(server, a, b);
    assert.equal((await post(b, id, 'reject')).status, 200);

    const res = await post(b, id, 'approve', { sharedCategoryIds: [family] });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'SHARE_REQUEST_INVALID_STATE');
    assert.equal((await shareRow(id)).status, 'REJECTED');
    assert.equal(await countSharedCategories(id), 0);
  });

  it('BR-19 BR-23 승인 직후 A는 가족 모임만 보고 B가 새로 만든 취미의 등산은 보지 못한다 (SC-17 R1·R3)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const day = kstDate(2);
    await createSchedule(server, b, {
      title: '가족 모임',
      startDate: day,
      endDate: day,
      categoryId: family,
    });
    const id = await requestShare(server, a, b);
    await approveShare(server, b, id, [family]);

    // 승인 이후 새로 만든 카테고리는 자동으로 공유되지 않는다
    const hobby = await addCategory(b, '취미');
    await createSchedule(server, b, {
      title: '등산',
      startDate: day,
      endDate: day,
      categoryId: hobby,
    });

    const schedules = await api(server, SCHEDULES, auth(a));
    assert.equal(schedules.status, 200);
    assert.deepEqual(
      schedules.body.schedules.map((s: { title: string }) => s.title),
      ['가족 모임'],
    );
    const occ = await api(server, `${OCCURRENCES}?from=${kstDate(0)}&to=${kstDate(10)}`, auth(a));
    assert.equal(occ.status, 200, JSON.stringify(occ.body));
    assert.deepEqual(
      occ.body.occurrences.map((o: { title: string }) => o.title),
      ['가족 모임'],
    );
  });

  it('6.1 역할이 아닌 전이는 404, 허용되지 않는 전이는 409 (SC-18 R4)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const id = await requestShare(server, a, b);

    const expectError = (
      res: Awaited<ReturnType<typeof api>>,
      status: number,
      code: string,
      label: string,
    ): void => {
      assert.equal(res.status, status, `${label}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.error.code, code, label);
    };
    const NOT_FOUND = 'SHARE_REQUEST_NOT_FOUND';
    const INVALID = 'SHARE_REQUEST_INVALID_STATE';

    // REQUESTED: 구독자는 reject 불가(404), 공유자의 stop·구독자의 unsubscribe는 상태 불일치(409)
    expectError(await post(a, id, 'reject'), 404, NOT_FOUND, 'REQUESTED 구독자 reject');
    expectError(await post(b, id, 'stop'), 409, INVALID, 'REQUESTED 공유자 stop');
    expectError(await post(a, id, 'unsubscribe'), 409, INVALID, 'REQUESTED 구독자 unsubscribe');
    expectError(await post(b, 'abc', 'reject'), 400, 'VALIDATION_ERROR', '형식 오류 ID');

    await approveShare(server, b, id, [family]);

    // APPROVED
    expectError(await post(a, id, 'stop'), 404, NOT_FOUND, 'APPROVED 구독자 stop');
    expectError(await post(b, id, 'unsubscribe'), 404, NOT_FOUND, 'APPROVED 공유자 unsubscribe');
    expectError(await post(b, id, 'reject'), 409, INVALID, 'APPROVED 공유자 reject');
    expectError(
      await post(b, id, 'approve', { sharedCategoryIds: [family] }),
      409,
      INVALID,
      'APPROVED 재승인',
    );
    assert.equal((await shareRow(id)).status, 'APPROVED');

    // STOPPED: 공유 카테고리 행은 남고, 더 이상 전이할 수 없다
    const stopped = await post(b, id, 'stop');
    assert.equal(stopped.status, 200, JSON.stringify(stopped.body));
    assert.equal(stopped.body.status, 'STOPPED');
    assert.deepEqual(stopped.body.sharedCategories, [{ id: family, name: '가족' }]);
    expectError(await post(b, id, 'stop'), 409, INVALID, 'STOPPED 재중지');
    expectError(await post(a, id, 'unsubscribe'), 409, INVALID, 'STOPPED unsubscribe');

    // UNSUBSCRIBED: 중지 후 다시 요청·승인한 새 요청을 구독자가 해지
    const second = await requestShare(server, a, b);
    await approveShare(server, b, second, [family]);
    const unsub = await post(a, second, 'unsubscribe');
    assert.equal(unsub.status, 200, JSON.stringify(unsub.body));
    assert.equal(unsub.body.status, 'UNSUBSCRIBED');
    assert.equal(unsub.body.role, 'SUBSCRIBER');
    expectError(await post(a, second, 'unsubscribe'), 409, INVALID, 'UNSUBSCRIBED 재해지');
  });

  it('ERD 5장 같은 요청을 동시에 승인·거절하면 하나만 성공하고 나머지는 409', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const id = await requestShare(server, a, b);

    const [approve, reject] = await Promise.all([
      post(b, id, 'approve', { sharedCategoryIds: [family] }),
      post(b, id, 'reject'),
    ]);
    assert.deepEqual(
      [approve.status, reject.status].sort(),
      [200, 409],
      JSON.stringify([approve.body, reject.body]),
    );
    const loser = approve.status === 409 ? approve : reject;
    assert.equal(loser.body.error.code, 'SHARE_REQUEST_INVALID_STATE');

    const row = await shareRow(id);
    if (approve.status === 200) {
      assert.equal(row.status, 'APPROVED');
      assert.equal(await countSharedCategories(id), 1);
    } else {
      assert.equal(row.status, 'REJECTED');
      assert.equal(await countSharedCategories(id), 0);
    }
  });

  it('BR-17 같은 상대에게 동시에 두 번 요청하면 하나만 201이고 하나는 409', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const results = await Promise.all([
      createWithMessage(a, b, '첫째'),
      createWithMessage(a, b, '둘째'),
    ]);
    assert.deepEqual(
      results.map((r) => r.status).sort(),
      [201, 409],
      JSON.stringify(results.map((r) => r.body)),
    );
    const dup = results.find((r) => r.status === 409)!;
    assert.equal(dup.body.error.code, 'SHARE_REQUEST_DUPLICATE');
    assert.equal(await countRequestsBy(a.user.id), 1);
  });

  it('BR-35 승인과 공유 카테고리 삭제가 동시에 일어나도 500이 나지 않는다', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const id = await requestShare(server, a, b);

    const [approve, del] = await Promise.all([
      post(b, id, 'approve', { sharedCategoryIds: [family] }),
      api(server, `${CATEGORIES}/${family}`, { method: 'DELETE', token: b.accessToken }),
    ]);
    assert.equal(del.status, 204, JSON.stringify(del.body));
    assert.ok([200, 400].includes(approve.status), JSON.stringify(approve.body));

    // 어느 쪽이 먼저든 카테고리는 사라졌고 공유 카테고리 행은 남지 않는다
    assert.equal(await countSharedCategories(id), 0);
    const row = await shareRow(id);
    if (approve.status === 200) {
      assert.equal(row.status, 'STOPPED'); // 승인 먼저 → 삭제가 공유 행을 지우고 중지
    } else {
      assert.equal(approve.body.error.code, 'SHARE_CATEGORY_INVALID'); // 삭제 먼저
      assert.equal(row.status, 'REQUESTED');
    }
  });

  // ---------- BE-12 취소 ----------

  it('BR-41 구독자가 REQUESTED를 cancel하면 200 CANCELED·decided_at 기록, 공유자 목록에서도 CANCELED (SC-19 R1)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const id = await requestShare(server, a, b);
    assert.equal((await shareRow(id)).decided_at, null);

    const res = await post(a, id, 'cancel');
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.id, id);
    assert.equal(res.body.status, 'CANCELED');
    assert.equal(res.body.role, 'SUBSCRIBER');
    assert.equal(typeof res.body.decidedAt, 'string');

    const row = await shareRow(id);
    assert.equal(row.status, 'CANCELED');
    assert.notEqual(row.decided_at, null);
    assert.deepEqual(
      (await list(b)).map((r) => [r.id, r.status]),
      [[id, 'CANCELED']],
    );
    assert.deepEqual(
      (await list(a)).map((r) => [r.id, r.status]),
      [[id, 'CANCELED']],
    );
  });

  it('D-5 공유자·제3자 cancel은 404, APPROVED·REJECTED cancel은 409, 형식 오류 ID는 400 (SC-19 R3)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const outsider = await signupUser(server);
    const family = await addCategory(b, '가족');
    const NOT_FOUND = 'SHARE_REQUEST_NOT_FOUND';
    const INVALID = 'SHARE_REQUEST_INVALID_STATE';

    const pending = await requestShare(server, a, b);
    for (const [label, user] of [
      ['공유자', b],
      ['제3자', outsider],
    ] as const) {
      const res = await post(user, pending, 'cancel');
      assert.equal(res.status, 404, label);
      assert.equal(res.body.error.code, NOT_FOUND, label);
    }
    assert.equal((await post(a, MISSING_ID, 'cancel')).status, 404);
    assert.equal((await shareRow(pending)).status, 'REQUESTED');

    const bad = await post(a, 'abc', 'cancel');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'VALIDATION_ERROR');

    await approveShare(server, b, pending, [family]);
    const approved = await post(a, pending, 'cancel');
    assert.equal(approved.status, 409);
    assert.equal(approved.body.error.code, INVALID);
    assert.equal((await shareRow(pending)).status, 'APPROVED');

    const c = await signupUser(server);
    const rejectedId = await requestShare(server, c, b);
    assert.equal((await post(b, rejectedId, 'reject')).status, 200);
    const rejected = await post(c, rejectedId, 'cancel');
    assert.equal(rejected.status, 409);
    assert.equal(rejected.body.error.code, INVALID);
    assert.equal((await shareRow(rejectedId)).status, 'REJECTED');
  });

  it('BR-41 CANCELED·STOPPED 상대에게 새 요청은 201 REQUESTED (SC-19 R2)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');

    const first = await requestShare(server, a, b);
    assert.equal((await post(a, first, 'cancel')).status, 200);
    const second = await createWithMessage(a, b, '다시 요청');
    assert.equal(second.status, 201, JSON.stringify(second.body));
    assert.equal(second.body.status, 'REQUESTED');

    await approveShare(server, b, second.body.id, [family]);
    assert.equal((await post(b, second.body.id, 'stop')).status, 200);
    const third = await createWithMessage(a, b, '또 요청');
    assert.equal(third.status, 201, JSON.stringify(third.body));
    assert.equal(third.body.status, 'REQUESTED');
    assert.equal(await countRequestsBy(a.user.id), 3);
  });

  // ---------- BE-15 공유 카테고리 변경 ----------

  async function patchCategories(
    user: SignedUpUser,
    id: string,
    body: unknown,
  ): ReturnType<typeof api> {
    return api(server, `${SHARES}/${id}`, { method: 'PATCH', body, token: user.accessToken });
  }

  async function scheduleTitles(user: SignedUpUser): Promise<string[]> {
    const res = await api(server, SCHEDULES, auth(user));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.schedules.map((x: { title: string }) => x.title);
  }

  async function occurrenceTitles(user: SignedUpUser): Promise<string[]> {
    const res = await api(
      server,
      `${OCCURRENCES}?from=${kstDate(0)}&to=${kstDate(10)}`,
      auth(user),
    );
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.occurrences.map((x: { title: string }) => x.title);
  }

  /** B: 가족('가족 모임')·업무('출장') 카테고리, A에게 '가족'만 승인. */
  async function approvedFamilyOnly() {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const family = await addCategory(b, '가족');
    const work = await addCategory(b, '업무');
    const day = kstDate(2);
    for (const [title, categoryId] of [
      ['가족 모임', family],
      ['출장', work],
    ] as const) {
      await createSchedule(server, b, { title, startDate: day, endDate: day, categoryId });
    }
    const id = await requestShare(server, a, b);
    await approveShare(server, b, id, [family]);
    return { a, b, family, work, id };
  }

  it("BR-42 '가족' 공유에 '업무'를 더하면 200이고 A의 목록에 출장이 보인다 (SC-20 R1)", async () => {
    const { a, b, family, work, id } = await approvedFamilyOnly();
    assert.deepEqual(await scheduleTitles(a), ['가족 모임']);

    const res = await patchCategories(b, id, { sharedCategoryIds: [family, work] });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.id, id);
    assert.equal(res.body.status, 'APPROVED');
    assert.deepEqual(
      res.body.sharedCategories.map((c: { id: string }) => c.id).sort(),
      [family, work].sort(),
    );
    assert.deepEqual((await scheduleTitles(a)).sort(), ['가족 모임', '출장']);
    assert.equal(await countSharedCategories(id), 2);
  });

  it("BR-42 '가족'을 빼면 200이고 A의 목록·회차에 가족 모임이 없다 (SC-20 R2)", async () => {
    const { a, b, work, id } = await approvedFamilyOnly();
    assert.deepEqual(await occurrenceTitles(a), ['가족 모임']);

    const res = await patchCategories(b, id, { sharedCategoryIds: [work] });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.sharedCategories, [{ id: work, name: '업무' }]);
    assert.deepEqual(await scheduleTitles(a), ['출장']);
    assert.deepEqual(await occurrenceTitles(a), ['출장']);
    assert.equal((await shareRow(id)).status, 'APPROVED');
  });

  it("BR-42 빈 목록은 400이고 공유 카테고리는 '업무' 그대로, 남의 카테고리가 섞이면 400 SHARE_CATEGORY_INVALID이고 그대로 (SC-20 E1·R3, BR-18a)", async () => {
    const { a, b, family, work, id } = await approvedFamilyOnly();
    assert.equal((await patchCategories(b, id, { sharedCategoryIds: [work] })).status, 200);

    for (const [label, body] of [
      ['빈 배열', { sharedCategoryIds: [] }],
      ['누락', {}],
      ['uuid 아님', { sharedCategoryIds: ['abc'] }],
    ] as const) {
      const res = await patchCategories(b, id, body);
      assert.equal(res.status, 400, label);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', label);
    }
    const aHobby = await addCategory(a, '취미');
    for (const ids of [[family, aHobby], [aHobby], [work, MISSING_ID]]) {
      const res = await patchCategories(b, id, { sharedCategoryIds: ids });
      assert.equal(res.status, 400, JSON.stringify(ids));
      assert.equal(res.body.error.code, 'SHARE_CATEGORY_INVALID');
    }
    const { rows } = await pool.query(
      'SELECT category_id FROM share_request_categories WHERE share_request_id = $1',
      [id],
    );
    assert.deepEqual(
      rows.map((r) => r.category_id),
      [work],
    );
    assert.deepEqual(await scheduleTitles(a), ['출장']);
  });

  it('D-5 구독자 PATCH는 404, REQUESTED·STOPPED 요청 PATCH는 409', async () => {
    const { a, b, family, id } = await approvedFamilyOnly();
    const body = { sharedCategoryIds: [family] };

    const bySubscriber = await patchCategories(a, id, body);
    assert.equal(bySubscriber.status, 404);
    assert.equal(bySubscriber.body.error.code, 'SHARE_REQUEST_NOT_FOUND');
    const outsider = await signupUser(server);
    assert.equal((await patchCategories(outsider, id, body)).status, 404);
    assert.equal((await patchCategories(b, MISSING_ID, body)).status, 404);
    assert.equal((await patchCategories(b, 'abc', body)).status, 400);

    const c = await signupUser(server);
    const requested = await requestShare(server, c, b);
    const onRequested = await patchCategories(b, requested, body);
    assert.equal(onRequested.status, 409);
    assert.equal(onRequested.body.error.code, 'SHARE_REQUEST_INVALID_STATE');
    assert.equal(await countSharedCategories(requested), 0);

    assert.equal((await post(b, id, 'stop')).status, 200);
    const onStopped = await patchCategories(b, id, body);
    assert.equal(onStopped.status, 409);
    assert.equal(onStopped.body.error.code, 'SHARE_REQUEST_INVALID_STATE');
    assert.equal((await shareRow(id)).status, 'STOPPED');
  });
});

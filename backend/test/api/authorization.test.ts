import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { pool } from '../../src/db.ts';
import {
  api,
  approveShare,
  auth,
  categoryIdByName,
  createSchedule,
  requestShare,
  signupUser,
  startServer,
} from './helpers.ts';
import type { ApiResponse, SignedUpUser, TestServer } from './helpers.ts';

const SHARES = '/api/v1/share-requests';
const CATEGORIES = '/api/v1/categories';
const SCHEDULES = '/api/v1/schedules';
const OCCURRENCES = '/api/v1/occurrences';
const DAY = '2030-06-10';

interface Fixture {
  a: SignedUpUser;
  b: SignedUpUser;
  c: SignedUpUser;
  family: string;
  work: string;
  familySchedule: string;
  workSchedule: string;
  /** A가 B의 '가족'을 구독 중(APPROVED) */
  abShare: string;
  /** C가 B에게 보낸 요청(REQUESTED) */
  cbRequested: string;
  /** B가 C에게 보내 C가 승인한 요청(APPROVED) */
  bcApproved: string;
}

describe('BE-10 권한 API 자동 테스트', () => {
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

  async function setup(): Promise<Fixture> {
    const a = await signupUser(server, { displayName: '에이' });
    const b = await signupUser(server, { displayName: '비' });
    const c = await signupUser(server, { displayName: '씨' });
    const family = await addCategory(b, '가족');
    const work = await addCategory(b, '업무');
    const familySchedule = (
      await createSchedule(server, b, {
        title: '가족 모임',
        startDate: DAY,
        endDate: DAY,
        categoryId: family,
      })
    ).id;
    const workSchedule = (
      await createSchedule(server, b, {
        title: '출장',
        startDate: DAY,
        endDate: DAY,
        categoryId: work,
      })
    ).id;
    const abShare = await requestShare(server, a, b);
    await approveShare(server, b, abShare, [family]);
    const cbRequested = await requestShare(server, c, b);
    const cMeal = await addCategory(c, '식사');
    const bcApproved = await requestShare(server, b, c);
    await approveShare(server, c, bcApproved, [cMeal]);
    return {
      a,
      b,
      c,
      family,
      work,
      familySchedule,
      workSchedule,
      abShare,
      cbRequested,
      bcApproved,
    };
  }

  /** B 토큰으로 본 B의 전체 상태. 거부된 요청 전후로 같아야 한다. */
  async function snapshotB(b: SignedUpUser): Promise<unknown[]> {
    const bodies: unknown[] = [];
    for (const path of [CATEGORIES, SCHEDULES, SHARES]) {
      const res = await api(server, path, auth(b));
      assert.equal(res.status, 200, `${path}: ${JSON.stringify(res.body)}`);
      bodies.push(res.body);
    }
    return bodies;
  }

  function expectError(res: ApiResponse, status: number, code: string, label: string): void {
    assert.equal(res.status, status, `${label}: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error.code, code, label);
  }

  it('NFR-07 BR-08a B의 일정 ID로 A가 조회·수정·삭제·완료하면 404 SCHEDULE_NOT_FOUND이고 B의 데이터는 그대로다 (SC-17 E2)', async () => {
    const f = await setup();
    const snap = await snapshotB(f.b);
    const url = `${SCHEDULES}/${f.workSchedule}`; // 공유되지 않은 카테고리의 일정
    const attempts: Array<[string, Promise<ApiResponse>]> = [
      ['GET', api(server, url, auth(f.a))],
      [
        'PATCH 제목',
        api(server, url, { method: 'PATCH', body: { title: '탈취' }, token: f.a.accessToken }),
      ],
      [
        'PATCH 완료',
        api(server, url, { method: 'PATCH', body: { isCompleted: true }, token: f.a.accessToken }),
      ],
      ['DELETE', api(server, url, { method: 'DELETE', token: f.a.accessToken })],
    ];
    for (const [label, pending] of attempts) {
      expectError(await pending, 404, 'SCHEDULE_NOT_FOUND', label);
    }
    assert.deepEqual(await snapshotB(f.b), snap);
  });

  it('NFR-07 BR-06 B의 카테고리 ID로 A가 수정·삭제하면 404 CATEGORY_NOT_FOUND이고 B의 데이터는 그대로다', async () => {
    const f = await setup();
    const snap = await snapshotB(f.b);
    for (const [name, id] of [
      ['공유받은 가족', f.family],
      ['비공유 업무', f.work],
    ] as const) {
      const url = `${CATEGORIES}/${id}`;
      expectError(
        await api(server, url, { method: 'PATCH', body: { name: '탈취' }, token: f.a.accessToken }),
        404,
        'CATEGORY_NOT_FOUND',
        `${name} 수정`,
      );
      expectError(
        await api(server, url, { method: 'DELETE', token: f.a.accessToken }),
        404,
        'CATEGORY_NOT_FOUND',
        `${name} 삭제`,
      );
    }
    assert.deepEqual(await snapshotB(f.b), snap);
  });

  it('NFR-07 BR-17 B와 C 사이의 공유 요청 ID로 A가 승인·거절·중지·해지하면 404 SHARE_REQUEST_NOT_FOUND이고 A의 목록에 없다', async () => {
    const f = await setup();
    const snap = await snapshotB(f.b);
    const aOwn = await categoryIdByName(f.a, '기본');
    for (const id of [f.cbRequested, f.bcApproved]) {
      for (const action of ['approve', 'reject', 'stop', 'unsubscribe']) {
        const res = await api(server, `${SHARES}/${id}/${action}`, {
          method: 'POST',
          body: action === 'approve' ? { sharedCategoryIds: [aOwn] } : undefined,
          token: f.a.accessToken,
        });
        expectError(res, 404, 'SHARE_REQUEST_NOT_FOUND', `${id} ${action}`);
      }
    }
    const mine = await api(server, SHARES, auth(f.a));
    assert.equal(mine.status, 200);
    assert.deepEqual(
      mine.body.shareRequests.map((s: { id: string }) => s.id),
      [f.abShare],
    );
    const { rows } = await pool.query('SELECT id, status FROM share_requests WHERE id = ANY($1)', [
      [f.cbRequested, f.bcApproved],
    ]);
    const status = new Map<string, string>(rows.map((r) => [r.id, r.status]));
    assert.equal(status.get(f.cbRequested), 'REQUESTED');
    assert.equal(status.get(f.bcApproved), 'APPROVED');
    assert.deepEqual(await snapshotB(f.b), snap);
  });

  it('BR-20a BR-20b 공유 일정의 수정·삭제·완료·기간 변경은 403 SCHEDULE_READ_ONLY이고 B의 데이터는 그대로다 (SC-17 E1, AA-04)', async () => {
    const f = await setup();
    const snap = await snapshotB(f.b);
    const url = `${SCHEDULES}/${f.familySchedule}`;
    assert.equal((await api(server, url, auth(f.a))).status, 200); // 열람은 된다
    const patches: Array<[string, Record<string, unknown>]> = [
      ['제목', { title: '탈취' }],
      ['완료', { isCompleted: true }],
      ['기간(드래그)', { startDate: '2030-06-11', endDate: '2030-06-11' }],
      ['카테고리', { categoryId: null }],
    ];
    for (const [label, body] of patches) {
      expectError(
        await api(server, url, { method: 'PATCH', body, token: f.a.accessToken }),
        403,
        'SCHEDULE_READ_ONLY',
        label,
      );
    }
    expectError(
      await api(server, url, { method: 'DELETE', token: f.a.accessToken }),
      403,
      'SCHEDULE_READ_ONLY',
      '삭제',
    );
    assert.deepEqual(await snapshotB(f.b), snap);
  });

  it('BR-22b 공유 중지·구독 해지 직후 같은 Access Token으로 조회하면 B·C의 일정과 카테고리가 없고 상세는 404 (SC-18 R1~R3, NFR-16)', async () => {
    const f = await setup();
    // A는 B의 가족(중지될 공유)과 C의 식사(해지할 공유)를 구독 중이어야 한다
    const cMeal = await categoryIdByName(f.c, '식사');
    const mealSchedule = (
      await createSchedule(server, f.c, {
        title: '식사 약속',
        startDate: DAY,
        endDate: DAY,
        categoryId: cMeal,
      })
    ).id;
    const acShare = await requestShare(server, f.a, f.c);
    await approveShare(server, f.c, acShare, [cMeal]);

    const view = async (): Promise<{ titles: string[]; categories: string[] }> => {
      const s = await api(server, SCHEDULES, auth(f.a));
      const c = await api(server, CATEGORIES, auth(f.a));
      assert.equal(s.status, 200);
      assert.equal(c.status, 200);
      return {
        titles: s.body.schedules.map((x: { title: string }) => x.title).sort(),
        categories: c.body.categories.map((x: { name: string }) => x.name).sort(),
      };
    };
    const shared = await view();
    assert.deepEqual(shared.titles, ['가족 모임', '식사 약속']);
    assert.ok(shared.categories.includes('가족') && shared.categories.includes('식사'));

    const stop = await api(server, `${SHARES}/${f.abShare}/stop`, {
      method: 'POST',
      token: f.b.accessToken,
    });
    assert.equal(stop.status, 200, JSON.stringify(stop.body));
    expectError(
      await api(server, `${SCHEDULES}/${f.familySchedule}`, auth(f.a)),
      404,
      'SCHEDULE_NOT_FOUND',
      '중지 직후 상세',
    );
    assert.deepEqual((await view()).titles, ['식사 약속']);

    const unsub = await api(server, `${SHARES}/${acShare}/unsubscribe`, {
      method: 'POST',
      token: f.a.accessToken,
    });
    assert.equal(unsub.status, 200, JSON.stringify(unsub.body));
    expectError(
      await api(server, `${SCHEDULES}/${mealSchedule}`, auth(f.a)),
      404,
      'SCHEDULE_NOT_FOUND',
      '해지 직후 상세',
    );
    const closed = await view();
    assert.deepEqual(closed.titles, []);
    assert.ok(!closed.categories.includes('가족') && !closed.categories.includes('식사'));

    const occ = await api(server, `${OCCURRENCES}?from=2030-06-01&to=2030-06-30`, auth(f.a));
    assert.equal(occ.status, 200, JSON.stringify(occ.body));
    assert.deepEqual(occ.body.occurrences, []);
  });

  it('BR-06 B의 카테고리 ID로 A가 일정을 등록하거나 옮기면 404 CATEGORY_NOT_FOUND이고 아무것도 생기지 않는다', async () => {
    const f = await setup();
    const snap = await snapshotB(f.b);
    const own = await createSchedule(server, f.a, {
      title: '내 일정',
      startDate: DAY,
      endDate: DAY,
    });
    const ownCategory = await categoryIdByName(f.a, '기본');

    for (const [name, categoryId] of [
      ['공유받은 가족', f.family],
      ['비공유 업무', f.work],
    ] as const) {
      expectError(
        await api(server, SCHEDULES, {
          body: { title: '침입', startDate: DAY, endDate: DAY, categoryId },
          token: f.a.accessToken,
        }),
        404,
        'CATEGORY_NOT_FOUND',
        `${name} 등록`,
      );
      expectError(
        await api(server, `${SCHEDULES}/${own.id}`, {
          method: 'PATCH',
          body: { categoryId },
          token: f.a.accessToken,
        }),
        404,
        'CATEGORY_NOT_FOUND',
        `${name} 이동`,
      );
    }
    const { rows } = await pool.query('SELECT id, category_id FROM schedules WHERE owner_id = $1', [
      f.a.user.id,
    ]);
    assert.deepEqual(rows, [{ id: own.id, category_id: ownCategory }]);
    assert.deepEqual(await snapshotB(f.b), snap);
  });

  it('NFR-07 토큰 없이 보호 API를 호출하면 모두 401 AUTH_REQUIRED이고 B의 데이터는 그대로다', async () => {
    const f = await setup();
    const snap = await snapshotB(f.b);
    const forged =
      f.b.accessToken.slice(0, -12) +
      (f.b.accessToken.at(-12) === 'A' ? 'B' : 'A') +
      f.b.accessToken.slice(-11);
    const routes: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: CATEGORIES },
      { method: 'POST', path: CATEGORIES, body: { name: '침입' } },
      { method: 'PATCH', path: `${CATEGORIES}/${f.family}`, body: { name: '탈취' } },
      { method: 'DELETE', path: `${CATEGORIES}/${f.family}` },
      { method: 'GET', path: SCHEDULES },
      { method: 'POST', path: SCHEDULES, body: { title: '침입', startDate: DAY, endDate: DAY } },
      { method: 'GET', path: `${SCHEDULES}/${f.familySchedule}` },
      { method: 'PATCH', path: `${SCHEDULES}/${f.familySchedule}`, body: { title: '탈취' } },
      { method: 'DELETE', path: `${SCHEDULES}/${f.familySchedule}` },
      { method: 'GET', path: `${OCCURRENCES}?from=2030-06-01&to=2030-06-30` },
      { method: 'GET', path: SHARES },
      { method: 'POST', path: SHARES, body: { loginId: f.b.loginId, message: '침입' } },
      {
        method: 'POST',
        path: `${SHARES}/${f.cbRequested}/approve`,
        body: { sharedCategoryIds: [f.work] },
      },
      { method: 'POST', path: `${SHARES}/${f.cbRequested}/reject` },
      { method: 'POST', path: `${SHARES}/${f.abShare}/stop` },
      { method: 'POST', path: `${SHARES}/${f.abShare}/unsubscribe` },
    ];
    for (const { method, path, body } of routes) {
      const label = `${method} ${path}`;
      expectError(
        await api(server, path, { method, body }),
        401,
        'AUTH_REQUIRED',
        `${label} 토큰 없음`,
      );
      expectError(
        await api(server, path, { method, body, token: 'forged.bearer.token' }),
        401,
        'AUTH_REQUIRED',
        `${label} 위조 토큰`,
      );
      expectError(
        await api(server, path, { method, body, token: forged }),
        401,
        'AUTH_REQUIRED',
        `${label} 서명 변조`,
      );
    }
    assert.deepEqual(await snapshotB(f.b), snap);
  });
});

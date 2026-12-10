import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { pool } from '../../src/db.ts';
import {
  api,
  auth,
  categoryIdByName,
  createSchedule,
  insertShare,
  kstDate,
  signupUser,
  startServer,
} from './helpers.ts';
import type { SignedUpUser, TestServer } from './helpers.ts';

const CATEGORIES = '/api/v1/categories';

async function countCategories(userId: string): Promise<number> {
  const { rows } = await pool.query('SELECT count(*) FROM categories WHERE owner_id = $1', [
    userId,
  ]);
  return Number(rows[0].count);
}

async function names(server: TestServer, user: SignedUpUser): Promise<string[]> {
  const res = await api(server, CATEGORIES, auth(user));
  assert.equal(res.status, 200);
  return res.body.categories.map((c: { name: string }) => c.name);
}

async function addCategory(server: TestServer, user: SignedUpUser, name: string): Promise<string> {
  const res = await api(server, CATEGORIES, { body: { name }, token: user.accessToken });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id;
}

describe('BE-06 카테고리 API', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  it("SC-04 R1 카테고리를 추가하고 이름을 바꾸면 목록에 '헬스'만 있다", async () => {
    const a = await signupUser(server, { displayName: '에이' });
    const created = await api(server, CATEGORIES, { body: { name: '운동' }, token: a.accessToken });
    assert.equal(created.status, 201);
    assert.equal(created.body.name, '운동');
    assert.equal(created.body.isDefault, false);
    assert.equal(created.body.isMine, true);
    assert.deepEqual(created.body.owner, { id: a.user.id, displayName: '에이' });
    assert.equal(created.body.scheduleCount, 0);
    assert.equal(created.body.isShared, false);

    const renamed = await api(server, `${CATEGORIES}/${created.body.id}`, {
      method: 'PATCH',
      body: { name: '헬스' },
      token: a.accessToken,
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.id, created.body.id);
    assert.equal(renamed.body.name, '헬스');

    const list = await names(server, a);
    assert.ok(list.includes('헬스'));
    assert.ok(!list.includes('운동'));
    assert.deepEqual(list, ['기본', '헬스']);
  });

  it('PA-13 앞뒤 공백을 제거해 저장하고 20자는 허용한다', async () => {
    const a = await signupUser(server);
    const trimmed = await api(server, CATEGORIES, {
      body: { name: '  업무  ' },
      token: a.accessToken,
    });
    assert.equal(trimmed.status, 201);
    assert.equal(trimmed.body.name, '업무');

    const twenty = '가'.repeat(20);
    const ok = await api(server, CATEGORIES, { body: { name: twenty }, token: a.accessToken });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.name, twenty);

    const patched = await api(server, `${CATEGORIES}/${ok.body.id}`, {
      method: 'PATCH',
      body: { name: '  다른 이름 ' },
      token: a.accessToken,
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.name, '다른 이름');
  });

  it('BR-04 이름이 비었거나 공백뿐이거나 21자면 400 VALIDATION_ERROR이고 카테고리 수가 그대로다', async () => {
    const a = await signupUser(server);
    const id = await addCategory(server, a, '원래');
    const countBefore = await countCategories(a.user.id);

    for (const name of ['', '   ', '가'.repeat(21)]) {
      const post = await api(server, CATEGORIES, { body: { name }, token: a.accessToken });
      assert.equal(post.status, 400, `POST ${JSON.stringify(name)}`);
      assert.equal(post.body.error.code, 'VALIDATION_ERROR');

      const patch = await api(server, `${CATEGORIES}/${id}`, {
        method: 'PATCH',
        body: { name },
        token: a.accessToken,
      });
      assert.equal(patch.status, 400, `PATCH ${JSON.stringify(name)}`);
      assert.equal(patch.body.error.code, 'VALIDATION_ERROR');
    }
    // name 누락·타입 오류도 400
    const missing = await api(server, CATEGORIES, { body: {}, token: a.accessToken });
    assert.equal(missing.status, 400);
    const wrongType = await api(server, CATEGORIES, { body: { name: 123 }, token: a.accessToken });
    assert.equal(wrongType.status, 400);

    assert.equal(await countCategories(a.user.id), countBefore);
    assert.deepEqual(await names(server, a), ['기본', '원래']);
  });

  it('BR-04 이미 있는 이름으로 추가·변경하면 409 CATEGORY_NAME_TAKEN', async () => {
    const a = await signupUser(server);
    await addCategory(server, a, '업무');
    const other = await addCategory(server, a, '개인');

    const dup = await api(server, CATEGORIES, { body: { name: '업무' }, token: a.accessToken });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'CATEGORY_NAME_TAKEN');

    // 기본 카테고리와 같은 이름도 중복
    const dupDefault = await api(server, CATEGORIES, {
      body: { name: '기본' },
      token: a.accessToken,
    });
    assert.equal(dupDefault.status, 409);
    assert.equal(dupDefault.body.error.code, 'CATEGORY_NAME_TAKEN');

    const rename = await api(server, `${CATEGORIES}/${other}`, {
      method: 'PATCH',
      body: { name: '업무' },
      token: a.accessToken,
    });
    assert.equal(rename.status, 409);
    assert.equal(rename.body.error.code, 'CATEGORY_NAME_TAKEN');

    // 다른 사용자는 같은 이름을 쓸 수 있다
    const b = await signupUser(server);
    const ok = await api(server, CATEGORIES, { body: { name: '업무' }, token: b.accessToken });
    assert.equal(ok.status, 201);

    assert.equal(await countCategories(a.user.id), 3);
    assert.deepEqual(await names(server, a), ['기본', '개인', '업무']);
  });

  it('BR-03 기본 카테고리 PATCH·DELETE는 409 CATEGORY_DEFAULT_LOCKED이고 데이터가 그대로다', async () => {
    const a = await signupUser(server);
    const defaultId = await categoryIdByName(a, '기본');
    const schedule = await createSchedule(server, a, {
      title: '기본 일정',
      startDate: kstDate(1),
      endDate: kstDate(1),
    });
    assert.equal(schedule.category.id, defaultId);

    const patch = await api(server, `${CATEGORIES}/${defaultId}`, {
      method: 'PATCH',
      body: { name: '바꿈' },
      token: a.accessToken,
    });
    assert.equal(patch.status, 409);
    assert.equal(patch.body.error.code, 'CATEGORY_DEFAULT_LOCKED');

    const del = await api(server, `${CATEGORIES}/${defaultId}`, {
      method: 'DELETE',
      token: a.accessToken,
    });
    assert.equal(del.status, 409);
    assert.equal(del.body.error.code, 'CATEGORY_DEFAULT_LOCKED');
    assert.equal(del.body.error.message, '기본 카테고리는 삭제할 수 없습니다.');

    const { rows } = await pool.query(
      `SELECT c.name, c.is_default,
              (SELECT count(*) FROM schedules s WHERE s.owner_id = c.owner_id AND s.category_id = c.id) AS n
         FROM categories c WHERE c.id = $1`,
      [defaultId],
    );
    assert.equal(rows[0].name, '기본');
    assert.equal(rows[0].is_default, true);
    assert.equal(Number(rows[0].n), 1);
  });

  it('L-05 다른 사용자의 카테고리와 공유받은 카테고리의 PATCH·DELETE는 404 CATEGORY_NOT_FOUND', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server, { displayName: '비' });
    const bId = await addCategory(server, b, '가족');
    await insertShare(a.user.id, b.user.id, [bId]); // A가 B의 '가족'을 공유받는 중

    for (const id of [bId, '00000000-0000-7000-8000-ffffffffffff']) {
      const patch = await api(server, `${CATEGORIES}/${id}`, {
        method: 'PATCH',
        body: { name: '탈취' },
        token: a.accessToken,
      });
      assert.equal(patch.status, 404);
      assert.equal(patch.body.error.code, 'CATEGORY_NOT_FOUND');

      const del = await api(server, `${CATEGORIES}/${id}`, {
        method: 'DELETE',
        token: a.accessToken,
      });
      assert.equal(del.status, 404);
      assert.equal(del.body.error.code, 'CATEGORY_NOT_FOUND');
    }
    // B의 카테고리와 공유는 그대로
    assert.deepEqual(await names(server, b), ['기본', '가족']);
    const { rows } = await pool.query(
      `SELECT count(*) FROM share_request_categories WHERE sharer_id = $1`,
      [b.user.id],
    );
    assert.equal(Number(rows[0].count), 1);
  });

  it('S-08 형식이 틀린 categoryId는 400', async () => {
    const a = await signupUser(server);
    const patch = await api(server, `${CATEGORIES}/not-a-uuid`, {
      method: 'PATCH',
      body: { name: '이름' },
      token: a.accessToken,
    });
    assert.equal(patch.status, 400);
    assert.equal(patch.body.error.code, 'VALIDATION_ERROR');
    const del = await api(server, `${CATEGORIES}/123`, { method: 'DELETE', token: a.accessToken });
    assert.equal(del.status, 400);
    assert.equal(del.body.error.code, 'VALIDATION_ERROR');
  });

  it('S-13 목록은 X-Timezone이 없거나 Mars/Base면 400 TIMEZONE_INVALID, 토큰이 없으면 401', async () => {
    const a = await signupUser(server);
    for (const timeZone of [null, 'Mars/Base']) {
      const res = await api(server, CATEGORIES, { token: a.accessToken, timeZone });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'TIMEZONE_INVALID');
    }
    const anon = await api(server, CATEGORIES);
    assert.equal(anon.status, 401);
  });

  it('BR-35 카테고리를 삭제하면 일정은 기본으로 옮겨지고 공유 카테고리가 0개가 된 공유만 STOPPED (SC-04 R2·A1)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server, { displayName: '비' });
    const c = await signupUser(server, { displayName: '씨' });
    const family = await addCategory(server, b, '가족');
    const work = await addCategory(server, b, '업무');
    const bDefault = await categoryIdByName(b, '기본');
    const meeting = await createSchedule(server, b, {
      title: '가족 모임',
      startDate: kstDate(3),
      endDate: kstDate(3),
      categoryId: family,
    });
    const shareA = await insertShare(a.user.id, b.user.id, [family]);
    const shareC = await insertShare(c.user.id, b.user.id, [family, work]);

    const del = await api(server, `${CATEGORIES}/${family}`, {
      method: 'DELETE',
      token: b.accessToken,
    });
    assert.equal(del.status, 204);
    assert.equal(del.body, null);

    // 일정은 남고 기본 카테고리로 이동
    const sch = await pool.query(
      'SELECT category_id FROM schedules WHERE id = $1 AND owner_id = $2',
      [meeting.id, b.user.id],
    );
    assert.equal(sch.rows.length, 1);
    assert.equal(sch.rows[0].category_id, bDefault);

    // 카테고리 삭제됨
    assert.deepEqual(await names(server, b), ['기본', '업무']);

    // A←B: 공유 카테고리 0개 → STOPPED, C←B: 업무만 남고 APPROVED
    const shares = await pool.query('SELECT id, status FROM share_requests WHERE sharer_id = $1', [
      b.user.id,
    ]);
    const status = new Map<string, string>(shares.rows.map((r) => [r.id, r.status]));
    assert.equal(status.get(shareA), 'STOPPED');
    assert.equal(status.get(shareC), 'APPROVED');

    const cats = await pool.query(
      'SELECT share_request_id, category_id FROM share_request_categories WHERE sharer_id = $1',
      [b.user.id],
    );
    assert.deepEqual(cats.rows, [{ share_request_id: shareC, category_id: work }]);

    // 삭제 후 A에게 가족 모임은 보이지 않는다
    const seen = await api(server, `/api/v1/schedules/${meeting.id}`, auth(a));
    assert.equal(seen.status, 404);
    // 삭제한 카테고리를 다시 삭제하면 404
    const again = await api(server, `${CATEGORIES}/${family}`, {
      method: 'DELETE',
      token: b.accessToken,
    });
    assert.equal(again.status, 404);
  });

  it('BR-46 목록은 내 카테고리와 승인됨 공유의 카테고리만 반환한다', async () => {
    const a = await signupUser(server, { displayName: '에이' });
    const b = await signupUser(server, { displayName: '비' });
    const c = await signupUser(server, { displayName: '씨' });
    const d = await signupUser(server, { displayName: '디' });
    const aWork = await addCategory(server, a, '업무');
    await addCategory(server, a, '개인');
    const bFamily = await addCategory(server, b, '가족');
    await addCategory(server, b, '비밀'); // 공유 안 함
    const cMeal = await addCategory(server, c, '식사');
    const dHidden = await addCategory(server, d, '숨김');
    await createSchedule(server, a, {
      title: '기본 일정',
      startDate: kstDate(1),
      endDate: kstDate(1),
    });
    for (const title of ['업무 1', '업무 2']) {
      await createSchedule(server, a, {
        title,
        startDate: kstDate(1),
        endDate: kstDate(1),
        categoryId: aWork,
      });
    }
    await insertShare(a.user.id, b.user.id, [bFamily]);
    await insertShare(a.user.id, c.user.id, [cMeal]);
    await insertShare(a.user.id, d.user.id, [dHidden], 'STOPPED');
    await insertShare(b.user.id, a.user.id, [aWork]); // B가 A의 업무를 구독 → isShared true

    const res = await api(server, CATEGORIES, auth(a));
    assert.equal(res.status, 200);
    const rows = res.body.categories as Array<{
      name: string;
      isDefault: boolean;
      isMine: boolean;
      owner: { id: string; displayName: string };
      scheduleCount: number | null;
      isShared: boolean | null;
    }>;
    // 내 카테고리(기본 먼저, 이름순) → 공유받은 카테고리(공유자 이름순)
    assert.deepEqual(
      rows.map((r) => r.name),
      ['기본', '개인', '업무', '가족', '식사'],
    );
    const by = new Map(rows.map((r) => [r.name, r]));
    assert.equal(by.get('기본')!.isDefault, true);
    assert.deepEqual(
      ['기본', '개인', '업무'].map((n) => [
        by.get(n)!.isMine,
        by.get(n)!.scheduleCount,
        by.get(n)!.isShared,
      ]),
      [
        [true, 1, false],
        [true, 0, false],
        [true, 2, true],
      ],
    );
    assert.deepEqual(by.get('업무')!.owner, { id: a.user.id, displayName: '에이' });

    const family = by.get('가족')!;
    assert.equal(family.isMine, false);
    assert.deepEqual(family.owner, { id: b.user.id, displayName: '비' });
    assert.equal(family.scheduleCount, null);
    assert.equal(family.isShared, null);
    assert.deepEqual(by.get('식사')!.owner, { id: c.user.id, displayName: '씨' });
    assert.equal(by.get('식사')!.isMine, false);
    // B의 비공유 카테고리와 STOPPED 공유의 카테고리는 없다
    assert.ok(!by.has('비밀'));
    assert.ok(!by.has('숨김'));
  });
});

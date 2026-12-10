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

const SCHEDULES = '/api/v1/schedules';
const CATEGORIES = '/api/v1/categories';
const MISSING_ID = '00000000-0000-7000-8000-ffffffffffff';

type Body = Record<string, unknown>;

function base(overrides: Body = {}): Body {
  return { title: '일정', startDate: kstDate(1), endDate: kstDate(1), ...overrides };
}

async function countSchedules(userId: string): Promise<number> {
  const { rows } = await pool.query('SELECT count(*) FROM schedules WHERE owner_id = $1', [userId]);
  return Number(rows[0].count);
}

async function dbRow(id: string): Promise<Record<string, unknown> | undefined> {
  const { rows } = await pool.query('SELECT * FROM schedules WHERE id = $1', [id]);
  return rows[0];
}

async function addCategory(server: TestServer, user: SignedUpUser, name: string): Promise<string> {
  const res = await api(server, CATEGORIES, { body: { name }, token: user.accessToken });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id;
}

describe('BE-07 일정 API', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  async function expectInvalid(user: SignedUpUser, body: Body, label: string): Promise<void> {
    const res = await api(server, SCHEDULES, { body, token: user.accessToken });
    assert.equal(res.status, 400, `${label}: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', label);
  }

  it('SC-05 R1 시간 지정 일정은 201, 카테고리 업무, NOT_STARTED', async () => {
    const a = await signupUser(server, { displayName: '에이' });
    const work = await addCategory(server, a, '업무');
    const res = await api(server, SCHEDULES, {
      body: {
        title: '주간 회의',
        memo: null,
        startDate: '2030-12-10',
        endDate: '2030-12-10',
        startTime: '14:00',
        endTime: '15:00',
        isAllDay: false,
        categoryId: work,
      },
      token: a.accessToken,
    });
    assert.equal(res.status, 201);
    const s = res.body;
    assert.equal(s.title, '주간 회의');
    assert.equal(s.memo, null);
    assert.equal(s.startAt, '2030-12-10T05:00:00.000Z');
    assert.equal(s.endAt, '2030-12-10T06:00:00.000Z');
    assert.equal(s.isAllDay, false);
    assert.equal(s.timeZone, 'Asia/Seoul');
    assert.equal(s.startDate, '2030-12-10');
    assert.equal(s.endDate, '2030-12-10');
    assert.equal(s.startTime, '14:00');
    assert.equal(s.endTime, '15:00');
    assert.equal(s.recurrence, null);
    assert.equal(s.isCompleted, false);
    assert.equal(s.progressStatus, 'NOT_STARTED');
    assert.equal(s.isMine, true);
    assert.deepEqual(s.owner, { id: a.user.id, displayName: '에이' });
    assert.deepEqual(s.category, { id: work, name: '업무' });
    assert.equal(typeof s.createdAt, 'string');
    assert.equal(typeof s.updatedAt, 'string');
    assert.equal(await countSchedules(a.user.id), 1);

    const got = await api(server, `${SCHEDULES}/${s.id}`, auth(a));
    assert.equal(got.status, 200);
    assert.deepEqual(got.body, s);
  });

  it('SC-05 R2 시간 없는 일정은 기본 카테고리의 종일 일정 (BR-05, BR-36)', async () => {
    const a = await signupUser(server);
    const res = await api(server, SCHEDULES, {
      body: { title: '연차', startDate: '2026-12-15', endDate: '2026-12-15' },
      token: a.accessToken,
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.isAllDay, true);
    assert.equal(res.body.startAt, '2026-12-14T15:00:00.000Z');
    assert.equal(res.body.endAt, '2026-12-15T15:00:00.000Z');
    assert.equal(res.body.startDate, '2026-12-15');
    assert.equal(res.body.endDate, '2026-12-15');
    assert.equal(res.body.startTime, null);
    assert.equal(res.body.endTime, null);
    assert.equal(res.body.memo, null);
    assert.deepEqual(res.body.category, {
      id: await categoryIdByName(a, '기본'),
      name: '기본',
    });

    // isAllDay true면 보낸 시간은 무시한다 (BR-36)
    const ignored = await createSchedule(server, a, {
      ...base(),
      startTime: '10:00',
      endTime: '11:00',
      isAllDay: true,
    });
    assert.equal(ignored.isAllDay, true);
    assert.equal(ignored.startTime, null);
  });

  it("BR-38 제목 ''·101자는 400", async () => {
    const a = await signupUser(server);
    await expectInvalid(a, base({ title: '' }), "title ''");
    await expectInvalid(a, base({ title: '가'.repeat(101) }), 'title 101자');
    await expectInvalid(a, base({ title: undefined }), 'title 없음');
    assert.equal(await countSchedules(a.user.id), 0);

    // 경계: 100자는 허용
    const ok = await createSchedule(server, a, base({ title: '가'.repeat(100) }));
    assert.equal(ok.title.length, 100);
  });

  it('BR-07b 종료가 시작보다 앞서면 400', async () => {
    const a = await signupUser(server);
    await expectInvalid(
      a,
      base({ startTime: '14:00', endTime: '13:59' }),
      '같은 날 종료 시각이 앞섬',
    );
    await expectInvalid(
      a,
      base({ startDate: kstDate(2), endDate: kstDate(1) }),
      '종일 종료일이 앞섬',
    );
    assert.equal(await countSchedules(a.user.id), 0);

    // PATCH도 같은 규칙, 실패하면 행이 그대로
    const s = await createSchedule(server, a, base({ startTime: '14:00', endTime: '15:00' }));
    const res = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { startDate: kstDate(1), endDate: kstDate(1), startTime: '14:00', endTime: '13:00' },
      token: a.accessToken,
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    const got = await api(server, `${SCHEDULES}/${s.id}`, auth(a));
    assert.equal(got.body.endTime, '15:00');
  });

  it('SC-06 E1 반복 종료일이 시작일보다 앞서면 400', async () => {
    const a = await signupUser(server);
    await expectInvalid(
      a,
      base({
        startDate: '2027-01-31',
        endDate: '2027-01-31',
        recurrence: { frequency: 'MONTHLY', until: '2027-01-30' },
      }),
      'until < start',
    );
    assert.equal(await countSchedules(a.user.id), 0);
    // 경계: until = 시작일은 허용
    const ok = await createSchedule(
      server,
      a,
      base({
        startDate: '2027-01-31',
        endDate: '2027-01-31',
        recurrence: { frequency: 'MONTHLY', until: '2027-01-31' },
      }),
    );
    assert.deepEqual(ok.recurrence, { frequency: 'MONTHLY', until: '2027-01-31' });
  });

  it('BR-06 다른 사용자의 카테고리 ID는 404 CATEGORY_NOT_FOUND', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const bWork = await addCategory(server, b, '업무');
    for (const categoryId of [bWork, MISSING_ID]) {
      const res = await api(server, SCHEDULES, {
        body: base({ categoryId }),
        token: a.accessToken,
      });
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, 'CATEGORY_NOT_FOUND');
    }
    assert.equal(await countSchedules(a.user.id), 0);

    // 공유받은 카테고리에도 일정을 만들 수 없다
    await insertShare(a.user.id, b.user.id, [bWork]);
    const shared = await api(server, SCHEDULES, {
      body: base({ categoryId: bWork }),
      token: a.accessToken,
    });
    assert.equal(shared.status, 404);
    assert.equal(shared.body.error.code, 'CATEGORY_NOT_FOUND');
    assert.equal(await countSchedules(a.user.id), 0);
    assert.equal(await countSchedules(b.user.id), 0);
  });

  it('BR-07a 형식·범위 오류 입력은 모두 400이고 행이 생기지 않는다', async () => {
    const a = await signupUser(server);
    await expectInvalid(a, base({ startTime: '14:00' }), '시작 시간만');
    await expectInvalid(a, base({ endTime: '15:00' }), '종료 시간만');
    await expectInvalid(a, base({ startTime: '25:00', endTime: '26:00' }), '시각 범위');
    await expectInvalid(a, base({ startTime: '9:00', endTime: '10:00' }), '시각 형식');
    await expectInvalid(a, base({ recurrence: { frequency: 'HOURLY' } }), 'frequency HOURLY');
    await expectInvalid(a, base({ memo: '가'.repeat(2001) }), '메모 2001자');
    await expectInvalid(a, base({ startDate: '2027-02-30', endDate: '2027-03-01' }), '없는 날짜');
    await expectInvalid(a, base({ startDate: '2026/12/10' }), '날짜 형식');
    await expectInvalid(a, base({ startDate: undefined }), 'startDate 없음');
    await expectInvalid(a, base({ endDate: undefined }), 'endDate 없음');
    await expectInvalid(a, base({ categoryId: 'not-a-uuid' }), 'categoryId 형식');
    await expectInvalid(a, base({ isAllDay: 'yes' }), 'isAllDay 타입');
    await expectInvalid(
      a,
      base({ recurrence: { frequency: 'DAILY', until: '2027-02-30' } }),
      'until 없는 날짜',
    );
    await expectInvalid(a, base({ title: '   ' }), '공백만 제목');
    assert.equal(await countSchedules(a.user.id), 0);

    // 경계: 메모 2000자, 시간 23:59 허용
    const ok = await createSchedule(
      server,
      a,
      base({ memo: '가'.repeat(2000), startTime: '23:59', endTime: '23:59' }),
    );
    assert.equal(ok.memo.length, 2000);
    assert.equal(ok.startTime, '23:59');
  });

  it('BR-12 매월 반복 일정은 schedules 1행', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(
      server,
      a,
      base({
        title: '월말 정산',
        startDate: '2027-01-31',
        endDate: '2027-01-31',
        recurrence: { frequency: 'MONTHLY', until: '2027-06-30' },
      }),
    );
    assert.deepEqual(s.recurrence, { frequency: 'MONTHLY', until: '2027-06-30' });
    assert.equal(await countSchedules(a.user.id), 1);
    const row = await dbRow(s.id);
    assert.equal(row!.recurrence_frequency, 'MONTHLY');

    // until 생략 = 무기한
    const open = await createSchedule(server, a, base({ recurrence: { frequency: 'WEEKLY' } }));
    assert.deepEqual(open.recurrence, { frequency: 'WEEKLY', until: null });
    assert.equal(await countSchedules(a.user.id), 2);
  });

  it('BR-14a 반복 일정의 시간을 PATCH하면 같은 1행이 바뀐다 (SC-07 R1)', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(
      server,
      a,
      base({
        title: '운동',
        startDate: kstDate(1),
        endDate: kstDate(1),
        startTime: '07:00',
        endTime: '08:00',
        recurrence: { frequency: 'WEEKLY' },
      }),
    );
    const res = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { startDate: kstDate(1), endDate: kstDate(1), startTime: '09:00', endTime: '10:00' },
      token: a.accessToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.id, s.id);
    assert.equal(res.body.startTime, '09:00');
    assert.equal(res.body.endTime, '10:00');
    assert.deepEqual(res.body.recurrence, { frequency: 'WEEKLY', until: null });
    assert.equal(res.body.title, '운동');
    assert.ok(res.body.updatedAt >= s.updatedAt);
    assert.equal(await countSchedules(a.user.id), 1);
  });

  it('BR-36 PATCH로 종일과 시간 지정을 오갈 수 있다', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(server, a, base({ startTime: '10:00', endTime: '11:00' }));
    const toAllDay = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { startDate: kstDate(1), endDate: kstDate(1), isAllDay: true },
      token: a.accessToken,
    });
    assert.equal(toAllDay.status, 200);
    assert.equal(toAllDay.body.isAllDay, true);
    assert.equal(toAllDay.body.startTime, null);

    const toTimed = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: {
        startDate: kstDate(1),
        endDate: kstDate(1),
        startTime: '13:00',
        endTime: '14:00',
        isAllDay: false,
      },
      token: a.accessToken,
    });
    assert.equal(toTimed.status, 200);
    assert.equal(toTimed.body.isAllDay, false);
    assert.equal(toTimed.body.startTime, '13:00');
  });

  it('SC-08 R1·R2 지연 일정을 완료하면 COMPLETED, 해제하면 OVERDUE', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(
      server,
      a,
      base({ startDate: kstDate(-7), endDate: kstDate(-3) }),
    );
    assert.equal(s.progressStatus, 'OVERDUE');

    const done = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { isCompleted: true },
      token: a.accessToken,
    });
    assert.equal(done.status, 200);
    assert.equal(done.body.isCompleted, true);
    assert.equal(done.body.progressStatus, 'COMPLETED');
    // 완료 토글은 기간을 바꾸지 않는다
    assert.equal(done.body.startAt, s.startAt);
    assert.equal(done.body.endAt, s.endAt);

    const undone = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { isCompleted: false },
      token: a.accessToken,
    });
    assert.equal(undone.status, 200);
    assert.equal(undone.body.isCompleted, false);
    assert.equal(undone.body.progressStatus, 'OVERDUE');
  });

  it('BR-20a·BR-20b 공유 일정은 GET 200 isMine false, PATCH·DELETE·완료는 403 SCHEDULE_READ_ONLY (SC-17 E1)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server, { displayName: '비' });
    const family = await addCategory(server, b, '가족');
    const s = await createSchedule(server, b, base({ title: '가족 모임', categoryId: family }));
    await insertShare(a.user.id, b.user.id, [family]);

    const got = await api(server, `${SCHEDULES}/${s.id}`, auth(a));
    assert.equal(got.status, 200);
    assert.equal(got.body.isMine, false);
    assert.deepEqual(got.body.owner, { id: b.user.id, displayName: '비' });
    assert.deepEqual(got.body.category, { id: family, name: '가족' });

    for (const body of [{ title: '탈취' }, { isCompleted: true }, { categoryId: null }]) {
      const res = await api(server, `${SCHEDULES}/${s.id}`, {
        method: 'PATCH',
        body,
        token: a.accessToken,
      });
      assert.equal(res.status, 403, JSON.stringify(body));
      assert.equal(res.body.error.code, 'SCHEDULE_READ_ONLY');
    }
    const del = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'DELETE',
      token: a.accessToken,
    });
    assert.equal(del.status, 403);
    assert.equal(del.body.error.code, 'SCHEDULE_READ_ONLY');

    const row = await dbRow(s.id);
    assert.equal(row!.title, '가족 모임');
    assert.equal(row!.is_completed, false);
    assert.equal(row!.category_id, family);
    assert.equal(row!.owner_id, b.user.id);
  });

  it('BR-19 공유되지 않은 카테고리의 일정은 GET·PATCH 404 (SC-17 E2)', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const secret = await addCategory(server, b, '출장');
    const stopped = await addCategory(server, b, '중단');
    const hidden = await createSchedule(
      server,
      b,
      base({ title: '출장 일정', categoryId: secret }),
    );
    const old = await createSchedule(server, b, base({ title: '중단 일정', categoryId: stopped }));
    await insertShare(a.user.id, b.user.id, [stopped], 'STOPPED');

    for (const s of [hidden, old]) {
      const got = await api(server, `${SCHEDULES}/${s.id}`, auth(a));
      assert.equal(got.status, 404);
      assert.equal(got.body.error.code, 'SCHEDULE_NOT_FOUND');
      const patch = await api(server, `${SCHEDULES}/${s.id}`, {
        method: 'PATCH',
        body: { isCompleted: true },
        token: a.accessToken,
      });
      assert.equal(patch.status, 404);
      assert.equal(patch.body.error.code, 'SCHEDULE_NOT_FOUND');
      const del = await api(server, `${SCHEDULES}/${s.id}`, {
        method: 'DELETE',
        token: a.accessToken,
      });
      assert.equal(del.status, 404);
      const row = await dbRow(s.id);
      assert.equal(row!.is_completed, false);
    }
  });

  it('S-13 X-Timezone이 없거나 Mars/Base면 400 TIMEZONE_INVALID', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(server, a, base());
    for (const timeZone of [null, 'Mars/Base']) {
      const post = await api(server, SCHEDULES, { body: base(), token: a.accessToken, timeZone });
      assert.equal(post.status, 400);
      assert.equal(post.body.error.code, 'TIMEZONE_INVALID');
      const patch = await api(server, `${SCHEDULES}/${s.id}`, {
        method: 'PATCH',
        body: { isCompleted: true },
        token: a.accessToken,
        timeZone,
      });
      assert.equal(patch.status, 400);
      assert.equal(patch.body.error.code, 'TIMEZONE_INVALID');
      const get = await api(server, `${SCHEDULES}/${s.id}`, { token: a.accessToken, timeZone });
      assert.equal(get.status, 400);
      assert.equal(get.body.error.code, 'TIMEZONE_INVALID');
    }
    assert.equal(await countSchedules(a.user.id), 1);
    assert.equal((await dbRow(s.id))!.is_completed, false);
  });

  it('401 토큰이 없으면 일정 API는 401', async () => {
    const res = await api(server, SCHEDULES, { body: base() });
    assert.equal(res.status, 401);
    const get = await api(server, `${SCHEDULES}/${MISSING_ID}`);
    assert.equal(get.status, 401);
  });

  it('EQ-01 기간을 수정하면 time_zone이 요청 X-Timezone으로 바뀌고 완료 토글만 하면 유지된다', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(server, a, base({ startTime: '10:00', endTime: '11:00' }));
    assert.equal(s.timeZone, 'Asia/Seoul');

    const date = kstDate(5);
    const moved = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { startDate: date, endDate: date, startTime: '09:00', endTime: '10:00' },
      token: a.accessToken,
      timeZone: 'America/New_York',
    });
    assert.equal(moved.status, 200);
    assert.equal(moved.body.timeZone, 'America/New_York');
    assert.equal((await dbRow(s.id))!.time_zone, 'America/New_York');
    const expectedStart = new Date(
      Temporal.PlainDateTime.from(`${date}T09:00`).toZonedDateTime('America/New_York')
        .epochMilliseconds,
    ).toISOString();
    assert.equal(moved.body.startAt, expectedStart);
    assert.equal(moved.body.startTime, '09:00');

    // 완료 토글만 보내면 time_zone·시각 유지(요청 X-Timezone이 달라도)
    const toggled = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { isCompleted: true },
      token: a.accessToken,
      timeZone: 'Asia/Seoul',
    });
    assert.equal(toggled.status, 200);
    assert.equal(toggled.body.timeZone, 'America/New_York');
    assert.equal(toggled.body.startAt, expectedStart);
    assert.equal(toggled.body.startTime, '09:00');
  });

  it('AQ-API-11 빈 본문과 시작일 없이 시간만 보낸 PATCH는 400', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(server, a, base({ startTime: '10:00', endTime: '11:00' }));
    const bodies: Body[] = [
      {},
      { startTime: '12:00', endTime: '13:00' },
      { startDate: kstDate(2) },
      { endDate: kstDate(2) },
      { isAllDay: true },
      { startDate: kstDate(2), endDate: kstDate(2), startTime: '12:00' },
      { title: '' },
      { title: '   ' },
      { isCompleted: 'true' },
    ];
    for (const body of bodies) {
      const res = await api(server, `${SCHEDULES}/${s.id}`, {
        method: 'PATCH',
        body,
        token: a.accessToken,
      });
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', JSON.stringify(body));
    }
    const got = await api(server, `${SCHEDULES}/${s.id}`, auth(a));
    assert.equal(got.body.startAt, s.startAt);
    assert.equal(got.body.title, '일정');
  });

  it('BR-38 PATCH 제목은 trim하고 메모는 그대로 저장한다, 기간은 유지', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(server, a, base({ startTime: '10:00', endTime: '11:00' }));
    const res = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { title: '  새 제목 ', memo: '  메모  ' },
      token: a.accessToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.title, '새 제목');
    assert.equal(res.body.memo, '  메모  ');
    assert.equal(res.body.startAt, s.startAt);
    assert.equal(res.body.endAt, s.endAt);

    const cleared = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { memo: null },
      token: a.accessToken,
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.memo, null);
  });

  it('BR-05 categoryId null PATCH는 기본으로 이동, 남의 카테고리는 404', async () => {
    const a = await signupUser(server);
    const b = await signupUser(server);
    const work = await addCategory(server, a, '업무');
    const bWork = await addCategory(server, b, '업무');
    const s = await createSchedule(server, a, base({ categoryId: work }));
    assert.equal(s.category.name, '업무');

    const bad = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { categoryId: bWork },
      token: a.accessToken,
    });
    assert.equal(bad.status, 404);
    assert.equal(bad.body.error.code, 'CATEGORY_NOT_FOUND');
    assert.equal((await dbRow(s.id))!.category_id, work);

    const res = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { categoryId: null },
      token: a.accessToken,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.category, { id: await categoryIdByName(a, '기본'), name: '기본' });

    const back = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { categoryId: work },
      token: a.accessToken,
    });
    assert.equal(back.body.category.name, '업무');
  });

  it('FR-11 recurrence null PATCH는 반복 해제', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(
      server,
      a,
      base({ recurrence: { frequency: 'MONTHLY', until: kstDate(400) } }),
    );
    assert.equal(s.recurrence.frequency, 'MONTHLY');
    const res = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { recurrence: null },
      token: a.accessToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.recurrence, null);
    const row = await dbRow(s.id);
    assert.equal(row!.recurrence_frequency, null);
    assert.equal(row!.recurrence_until, null);

    // 반복을 새로 지정
    const again = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { recurrence: { frequency: 'DAILY' } },
      token: a.accessToken,
    });
    assert.deepEqual(again.body.recurrence, { frequency: 'DAILY', until: null });
  });

  it('SC-06 E1 반복만 PATCH해도 시작일보다 앞선 종료일은 400', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(
      server,
      a,
      base({ startDate: kstDate(10), endDate: kstDate(10), recurrence: { frequency: 'WEEKLY' } }),
    );
    const res = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'PATCH',
      body: { recurrence: { frequency: 'WEEKLY', until: kstDate(5) } },
      token: a.accessToken,
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    const row = await dbRow(s.id);
    assert.equal(row!.recurrence_until, null);
  });

  it('SC-07 R2 삭제하면 204이고 이후 GET은 404', async () => {
    const a = await signupUser(server);
    const s = await createSchedule(server, a, base());
    const del = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'DELETE',
      token: a.accessToken,
    });
    assert.equal(del.status, 204);
    assert.equal(del.body, null);
    const got = await api(server, `${SCHEDULES}/${s.id}`, auth(a));
    assert.equal(got.status, 404);
    assert.equal(got.body.error.code, 'SCHEDULE_NOT_FOUND');
    assert.equal(await dbRow(s.id), undefined);
    const again = await api(server, `${SCHEDULES}/${s.id}`, {
      method: 'DELETE',
      token: a.accessToken,
    });
    assert.equal(again.status, 404);
  });

  it('D-6 없는 일정 ID는 404', async () => {
    const a = await signupUser(server);
    const get = await api(server, `${SCHEDULES}/${MISSING_ID}`, auth(a));
    assert.equal(get.status, 404);
    assert.equal(get.body.error.code, 'SCHEDULE_NOT_FOUND');
    const patch = await api(server, `${SCHEDULES}/${MISSING_ID}`, {
      method: 'PATCH',
      body: { isCompleted: true },
      token: a.accessToken,
    });
    assert.equal(patch.status, 404);
    assert.equal(patch.body.error.code, 'SCHEDULE_NOT_FOUND');
    const del = await api(server, `${SCHEDULES}/${MISSING_ID}`, {
      method: 'DELETE',
      token: a.accessToken,
    });
    assert.equal(del.status, 404);
    assert.equal(del.body.error.code, 'SCHEDULE_NOT_FOUND');
  });

  it('S-08 형식이 틀린 scheduleId는 400', async () => {
    const a = await signupUser(server);
    const get = await api(server, `${SCHEDULES}/not-a-uuid`, auth(a));
    assert.equal(get.status, 400);
    assert.equal(get.body.error.code, 'VALIDATION_ERROR');
    const patch = await api(server, `${SCHEDULES}/123`, {
      method: 'PATCH',
      body: { isCompleted: true },
      token: a.accessToken,
    });
    assert.equal(patch.status, 400);
    const del = await api(server, `${SCHEDULES}/abc`, { method: 'DELETE', token: a.accessToken });
    assert.equal(del.status, 400);
    assert.equal(del.body.error.code, 'VALIDATION_ERROR');
  });
});

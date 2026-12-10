import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  api,
  auth,
  createSchedule,
  insertShare,
  kstDate,
  signupUser,
  startServer,
} from './helpers.ts';
import type { SignedUpUser, TestServer } from './helpers.ts';

const SCHEDULES = '/api/v1/schedules';
const OCCURRENCES = '/api/v1/occurrences';
const CATEGORIES = '/api/v1/categories';
const STATUS_ORDER = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE'];

interface ListedSchedule {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  progressStatus: string;
  isMine: boolean;
  owner: { id: string; displayName: string };
  category: { id: string; name: string };
}

interface ListedOccurrence {
  scheduleId: string;
  title: string;
  startAt: string;
  isRecurring: boolean;
  progressStatus: string;
  isMine: boolean;
  owner: { id: string; displayName: string };
  category: { id: string; name: string };
}

async function addCategory(server: TestServer, user: SignedUpUser, name: string): Promise<string> {
  const res = await api(server, CATEGORIES, { body: { name }, token: user.accessToken });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id;
}

const titles = (rows: Array<{ title: string }>): string[] => rows.map((r) => r.title);

describe('BE-08 일정 목록·회차 API', () => {
  let server: TestServer;
  let a: SignedUpUser;
  let b: SignedUpUser;
  let c: SignedUpUser;
  let aWork: string;
  let bFamily: string;
  let bWork: string;

  async function list(query = ''): Promise<ListedSchedule[]> {
    const res = await api(server, `${SCHEDULES}${query}`, auth(a));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.schedules;
  }

  async function occurrences(query: string): Promise<ListedOccurrence[]> {
    const res = await api(server, `${OCCURRENCES}${query}`, auth(a));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.occurrences;
  }

  before(async () => {
    server = await startServer();
    a = await signupUser(server, { displayName: '에이' });
    b = await signupUser(server, { displayName: '비' });
    c = await signupUser(server, { displayName: '씨' });
    aWork = await addCategory(server, a, '업무');
    bFamily = await addCategory(server, b, '가족');
    bWork = await addCategory(server, b, '업무');
    const cMeal = await addCategory(server, c, '식사');

    // A: 내 일정 6건
    await createSchedule(server, a, {
      title: 'X',
      startDate: kstDate(2),
      endDate: kstDate(2),
      startTime: '10:00',
      endTime: '11:00',
      categoryId: aWork,
    });
    await createSchedule(server, a, { title: 'Y', startDate: kstDate(-1), endDate: kstDate(1) });
    await createSchedule(server, a, { title: 'Z', startDate: kstDate(-7), endDate: kstDate(-3) });
    const w = await createSchedule(server, a, {
      title: 'W',
      startDate: kstDate(-7),
      endDate: kstDate(-7),
    });
    const done = await api(server, `${SCHEDULES}/${w.id}`, {
      method: 'PATCH',
      body: { isCompleted: true },
      token: a.accessToken,
    });
    assert.equal(done.status, 200);
    await createSchedule(server, a, {
      title: '운동',
      startDate: '2026-12-01',
      endDate: '2026-12-01',
      startTime: '07:00',
      endTime: '08:00',
      recurrence: { frequency: 'WEEKLY' },
    });
    await createSchedule(server, a, {
      title: '월말 정산',
      startDate: '2027-01-31',
      endDate: '2027-01-31',
      recurrence: { frequency: 'MONTHLY', until: '2027-06-30' },
    });
    // B: 가족 모임(공유됨), 출장(비공유)
    await createSchedule(server, b, {
      title: '가족 모임',
      startDate: kstDate(5),
      endDate: kstDate(5),
      categoryId: bFamily,
    });
    await createSchedule(server, b, {
      title: '출장',
      startDate: kstDate(3),
      endDate: kstDate(3),
      categoryId: bWork,
    });
    // C: 점심 약속(공유됨)
    await createSchedule(server, c, {
      title: '점심 약속',
      startDate: kstDate(4),
      endDate: kstDate(4),
      categoryId: cMeal,
    });
    await insertShare(a.user.id, b.user.id, [bFamily]);
    await insertShare(a.user.id, c.user.id, [cMeal]);
  });

  after(async () => {
    await server.close();
  });

  it('SC-09 R1 목록은 내 일정 6건과 공유 일정 2건이고 반복은 1행, 출장은 없고 시작 일시 오름차순', async () => {
    const rows = await list();
    assert.equal(rows.length, 8);
    assert.deepEqual(
      [...titles(rows)].sort(),
      ['W', 'X', 'Y', 'Z', '가족 모임', '월말 정산', '운동', '점심 약속'].sort(),
    );
    assert.equal(rows.filter((r) => r.title === '운동').length, 1);
    assert.equal(rows.filter((r) => r.title === '월말 정산').length, 1);
    assert.ok(!titles(rows).includes('출장'));
    assert.equal(rows.filter((r) => r.isMine).length, 6);
    for (let i = 1; i < rows.length; i++) {
      assert.ok(rows[i - 1]!.startAt <= rows[i]!.startAt, `${i}번째가 앞 항목보다 빠르다`);
    }
  });

  it('SC-09 X·Y·Z·W의 진행 상태는 NOT_STARTED·IN_PROGRESS·OVERDUE·COMPLETED', async () => {
    const byTitle = new Map((await list()).map((r) => [r.title, r.progressStatus]));
    assert.equal(byTitle.get('X'), 'NOT_STARTED');
    assert.equal(byTitle.get('Y'), 'IN_PROGRESS');
    assert.equal(byTitle.get('Z'), 'OVERDUE');
    assert.equal(byTitle.get('W'), 'COMPLETED');
    assert.equal(byTitle.get('운동'), 'IN_PROGRESS');
  });

  it('BR-24 status=NOT_STARTED&status=OVERDUE는 IN_PROGRESS·COMPLETED가 없고 X·Z·가족 모임을 포함 (SC-09 R3)', async () => {
    const rows = await list('?status=NOT_STARTED&status=OVERDUE');
    const t = titles(rows);
    for (const title of ['X', 'Z', '가족 모임']) assert.ok(t.includes(title), title);
    for (const title of ['Y', 'W', '운동']) assert.ok(!t.includes(title), title);
    assert.ok(rows.every((r) => ['NOT_STARTED', 'OVERDUE'].includes(r.progressStatus)));
    // status 하나만
    const completed = await list('?status=COMPLETED');
    assert.deepEqual(titles(completed), ['W']);
  });

  it('BR-24 여기에 categoryId=A의 업무를 더하면 X만 남는다 (SC-09 R4)', async () => {
    const rows = await list(`?status=NOT_STARTED&status=OVERDUE&categoryId=${aWork}`);
    assert.deepEqual(titles(rows), ['X']);
    // 카테고리만: 업무는 X뿐(B의 출장은 보이지 않는다)
    assert.deepEqual(titles(await list(`?categoryId=${aWork}`)), ['X']);
    // 카테고리 여러 개는 OR, 공유받은 카테고리도 필터 가능
    const multi = await list(`?categoryId=${aWork}&categoryId=${bFamily}`);
    assert.deepEqual(titles(multi).sort(), ['X', '가족 모임']);
    // 보이지 않는 카테고리(B의 업무)는 결과가 비어 있다
    assert.deepEqual(await list(`?categoryId=${bWork}`), []);
  });

  it('BR-27 sort=endAt&order=desc는 종료 일시 내림차순 (SC-09 R5)', async () => {
    const rows = await list('?sort=endAt&order=desc');
    assert.equal(rows.length, 8);
    for (let i = 1; i < rows.length; i++) {
      assert.ok(rows[i - 1]!.endAt >= rows[i]!.endAt, `${i}번째`);
    }
    const asc = await list('?sort=endAt&order=asc');
    for (let i = 1; i < asc.length; i++) assert.ok(asc[i - 1]!.endAt <= asc[i]!.endAt);

    const byStatus = await list('?sort=progressStatus');
    const idx = byStatus.map((r) => STATUS_ORDER.indexOf(r.progressStatus));
    assert.deepEqual(
      idx,
      [...idx].sort((x, y) => x - y),
    );

    const byCategory = await list('?sort=category&order=desc');
    const names = byCategory.map((r) => r.category.name);
    assert.deepEqual(
      names,
      [...names].sort((x, y) => y.localeCompare(x, 'ko')),
    );
  });

  it('S-08 sort=password·order=sideways·status=DONE은 400', async () => {
    for (const q of [
      '?sort=password',
      '?order=sideways',
      '?status=DONE',
      '?categoryId=not-a-uuid',
      '?status=NOT_STARTED&status=DONE',
    ]) {
      const res = await api(server, `${SCHEDULES}${q}`, auth(a));
      assert.equal(res.status, 400, q);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', q);
    }
  });

  it('SC-06 R2·R3 2027-01-01~02-11 회차에서 월말 정산은 1/31 한 건, 운동은 6건 모두 화요일 07:00 KST', async () => {
    const rows = await occurrences('?from=2027-01-01&to=2027-02-11');
    const settle = rows.filter((r) => r.title === '월말 정산');
    assert.equal(settle.length, 1);
    assert.equal(settle[0]!.startAt, '2027-01-30T15:00:00.000Z');
    assert.equal(settle[0]!.isRecurring, true);

    const workout = rows.filter((r) => r.title === '운동');
    assert.equal(workout.length, 6);
    for (const o of workout) {
      const kst = new Date(new Date(o.startAt).getTime() + 9 * 3600_000);
      assert.equal(kst.getUTCDay(), 2, `${o.startAt} 화요일`);
      assert.equal(kst.getUTCHours(), 7);
      assert.equal(kst.getUTCMinutes(), 0);
      assert.equal(o.isRecurring, true);
      assert.equal(o.isMine, true);
    }
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1]!.startAt <= rows[i]!.startAt);
  });

  it('SC-06 R2 2027-02-01~03-01에는 월말 정산이 없다', async () => {
    const rows = await occurrences('?from=2027-02-01&to=2027-03-01');
    assert.ok(!titles(rows).includes('월말 정산'));
    assert.ok(titles(rows).includes('운동'));
  });

  it('NFR-04 범위 42일은 200, 43일은 400', async () => {
    const ok = await api(server, `${OCCURRENCES}?from=2027-01-01&to=2027-02-12`, auth(a));
    assert.equal(ok.status, 200);
    const tooLong = await api(server, `${OCCURRENCES}?from=2027-01-01&to=2027-02-13`, auth(a));
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.body.error.code, 'VALIDATION_ERROR');
    assert.equal(tooLong.body.error.message, '조회 범위는 최대 42일입니다.');
  });

  it('S-08 from≥to, to 누락, 없는 날짜는 400', async () => {
    for (const q of [
      '?from=2027-01-10&to=2027-01-10',
      '?from=2027-01-11&to=2027-01-10',
      '?from=2027-01-01',
      '?to=2027-01-10',
      '',
      '?from=2027-02-30&to=2027-03-10',
      '?from=2027/01/01&to=2027/01/10',
      '?from=2027-01-01&to=2027-01-10&status=DONE',
      '?from=2027-01-01&to=2027-01-10&categoryId=nope',
    ]) {
      const res = await api(server, `${OCCURRENCES}${q}`, auth(a));
      assert.equal(res.status, 400, q);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', q);
    }
  });

  it('S-13 회차 조회도 X-Timezone이 없거나 Mars/Base면 400 TIMEZONE_INVALID, 토큰이 없으면 401', async () => {
    for (const timeZone of [null, 'Mars/Base']) {
      const res = await api(server, `${OCCURRENCES}?from=2027-01-01&to=2027-01-10`, {
        token: a.accessToken,
        timeZone,
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'TIMEZONE_INVALID');
      const l = await api(server, SCHEDULES, { token: a.accessToken, timeZone });
      assert.equal(l.status, 400);
      assert.equal(l.body.error.code, 'TIMEZONE_INVALID');
    }
    assert.equal((await api(server, `${OCCURRENCES}?from=2027-01-01&to=2027-01-10`)).status, 401);
    assert.equal((await api(server, SCHEDULES)).status, 401);
  });

  it("AA-03 B의 일정은 목록과 회차 모두 isMine false, owner.displayName '비'", async () => {
    const family = (await list()).find((r) => r.title === '가족 모임')!;
    assert.equal(family.isMine, false);
    assert.deepEqual(family.owner, { id: b.user.id, displayName: '비' });
    assert.deepEqual(family.category, { id: bFamily, name: '가족' });
    const lunch = (await list()).find((r) => r.title === '점심 약속')!;
    assert.equal(lunch.isMine, false);
    assert.equal(lunch.owner.displayName, '씨');

    const occ = await occurrences(`?from=${kstDate(0)}&to=${kstDate(10)}`);
    const familyOcc = occ.find((o) => o.title === '가족 모임')!;
    assert.equal(familyOcc.isMine, false);
    assert.deepEqual(familyOcc.owner, { id: b.user.id, displayName: '비' });
    assert.equal(familyOcc.scheduleId, family.id);
    assert.equal(familyOcc.isRecurring, false);
    assert.ok(!titles(occ).includes('출장'));
  });

  it('BR-24 회차 조회도 status·categoryId 필터를 적용한다', async () => {
    const range = `from=${kstDate(-10)}&to=${kstDate(10)}`;
    const all = titles(await occurrences(`?${range}`));
    for (const title of ['X', 'Y', 'Z', 'W', '가족 모임', '점심 약속', '운동']) {
      assert.ok(all.includes(title), title);
    }

    const filtered = await occurrences(`?${range}&status=NOT_STARTED&status=OVERDUE`);
    const t = titles(filtered);
    for (const title of ['X', 'Z', '가족 모임', '점심 약속']) assert.ok(t.includes(title), title);
    for (const title of ['Y', 'W', '운동']) assert.ok(!t.includes(title), title);
    assert.ok(filtered.every((o) => ['NOT_STARTED', 'OVERDUE'].includes(o.progressStatus)));

    const work = await occurrences(
      `?${range}&status=NOT_STARTED&status=OVERDUE&categoryId=${aWork}`,
    );
    assert.deepEqual(titles(work), ['X']);
    assert.equal(work[0]!.category.id, aWork);
  });

  // ---------- BE-11 공유자 필터·기간 조회 ----------

  const plusOneDay = (date: string): string =>
    Temporal.PlainDate.from(date).add({ days: 1 }).toString();
  const idSet = (rows: Array<{ id: string }>): string[] =>
    [...new Set(rows.map((r) => r.id))].sort();

  it('BR-25 sharerId=B만 → 가족 모임만, sharerId=A만 → 내 일정 6건, A+C → 내 일정+점심 약속, 모르는 uuid → 0건, nope → 400 (SC-10 R2, SC-12 R3)', async () => {
    assert.deepEqual(titles(await list(`?sharerId=${b.user.id}`)), ['가족 모임']);

    const mine = await list(`?sharerId=${a.user.id}`);
    assert.equal(mine.length, 6);
    assert.ok(mine.every((r) => r.isMine));

    const aAndC = await list(`?sharerId=${a.user.id}&sharerId=${c.user.id}`);
    assert.deepEqual(
      [...titles(aAndC)].sort(),
      ['W', 'X', 'Y', 'Z', '월말 정산', '운동', '점심 약속'].sort(),
    );

    // 다른 항목과 AND
    assert.deepEqual(titles(await list(`?sharerId=${b.user.id}&categoryId=${bFamily}`)), [
      '가족 모임',
    ]);
    assert.deepEqual(await list(`?sharerId=${c.user.id}&categoryId=${bFamily}`), []);

    assert.deepEqual(await list('?sharerId=00000000-0000-7000-8000-ffffffffffff'), []);
    // 공유받지 않은 사용자의 ID도 오류가 아니라 0건
    assert.deepEqual(await list(`?sharerId=${b.user.id}&categoryId=${bWork}`), []);

    for (const path of [SCHEDULES, OCCURRENCES]) {
      const query =
        path === SCHEDULES ? '?sharerId=nope' : '?from=2027-01-01&to=2027-01-10&sharerId=nope';
      const res = await api(server, `${path}${query}`, auth(a));
      assert.equal(res.status, 400, path);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', path);
    }

    // 회차 조회에도 같은 필터
    const range = `from=${kstDate(-10)}&to=${kstDate(10)}`;
    assert.deepEqual(titles(await occurrences(`?${range}&sharerId=${b.user.id}`)), ['가족 모임']);
    const occMine = await occurrences(`?${range}&sharerId=${a.user.id}`);
    assert.ok(occMine.length > 0 && occMine.every((o) => o.isMine));
  });

  it('BR-47 from=2027-02-01&to=2027-02-28에는 월말 정산이 없고 운동은 있다, 2027-03-01~03-31에는 월말 정산 1행 (SC-10 R3·R4)', async () => {
    const feb = await list('?from=2027-02-01&to=2027-02-28');
    assert.ok(!titles(feb).includes('월말 정산'));
    assert.equal(titles(feb).filter((t) => t === '운동').length, 1); // 반복도 1행

    const mar = await list('?from=2027-03-01&to=2027-03-31');
    assert.equal(titles(mar).filter((t) => t === '월말 정산').length, 1);
  });

  it('BR-47 2027-02-27~03-02 일정은 두 기간 모두에 포함, 2027-03-01 종일 일정은 2월 조회에 없다(to 포함 경계) (SC-10 R5)', async () => {
    const u = await signupUser(server);
    await createSchedule(server, u, {
      title: '걸친 일정',
      startDate: '2027-02-27',
      endDate: '2027-03-02',
    });
    await createSchedule(server, u, {
      title: '삼월 하루',
      startDate: '2027-03-01',
      endDate: '2027-03-01',
    });
    const get = async (from: string, to: string): Promise<string[]> => {
      const res = await api(server, `${SCHEDULES}?from=${from}&to=${to}`, auth(u));
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return titles(res.body.schedules).sort();
    };
    assert.deepEqual(await get('2027-02-01', '2027-02-28'), ['걸친 일정']);
    assert.deepEqual(await get('2027-03-01', '2027-03-31'), ['걸친 일정', '삼월 하루']);
    // to는 그 날을 포함: 2/28 하루 조회에도 걸친 일정, 3/1 하루 조회에는 둘 다
    assert.deepEqual(await get('2027-02-28', '2027-02-28'), ['걸친 일정']);
    assert.deepEqual(await get('2027-03-01', '2027-03-01'), ['걸친 일정', '삼월 하루']);
    assert.deepEqual(await get('2027-02-01', '2027-03-01'), ['걸친 일정', '삼월 하루']);
  });

  it('SC-12 R4 sharerId·categoryId·기간이 같으면 /schedules와 /occurrences(to+1)의 일정 ID 집합이 같다', async () => {
    const cases: Array<[string, string, string]> = [
      [`sharerId=${b.user.id}&categoryId=${bFamily}`, kstDate(0), kstDate(10)],
      [`sharerId=${a.user.id}`, '2027-01-01', '2027-02-11'],
      [`sharerId=${a.user.id}&sharerId=${c.user.id}`, kstDate(-10), kstDate(10)],
    ];
    for (const [filter, from, to] of cases) {
      const sch = await api(server, `${SCHEDULES}?${filter}&from=${from}&to=${to}`, auth(a));
      assert.equal(sch.status, 200, JSON.stringify(sch.body));
      const occ = await occurrences(`?${filter}&from=${from}&to=${plusOneDay(to)}`);
      const ids = idSet(sch.body.schedules);
      assert.ok(ids.length > 0, filter);
      assert.deepEqual(
        ids,
        [...new Set(occ.map((o) => o.scheduleId))].sort(),
        `${filter} ${from}~${to}`,
      );
    }
  });

  it('S-08 /schedules의 from만·to만·from>to·없는 날짜는 400, from=to는 200, 1년 범위는 200', async () => {
    for (const q of [
      '?from=2027-01-01',
      '?to=2027-01-10',
      '?from=2027-01-11&to=2027-01-10',
      '?from=2027-02-30&to=2027-03-10',
      '?from=2027/01/01&to=2027/01/10',
    ]) {
      const res = await api(server, `${SCHEDULES}${q}`, auth(a));
      assert.equal(res.status, 400, q);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', q);
    }
    for (const q of ['?from=2027-01-10&to=2027-01-10', '?from=2027-01-01&to=2027-12-31']) {
      const res = await api(server, `${SCHEDULES}${q}`, auth(a));
      assert.equal(res.status, 200, q);
      assert.ok(Array.isArray(res.body.schedules));
    }
  });
});

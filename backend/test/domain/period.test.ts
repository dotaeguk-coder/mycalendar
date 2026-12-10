import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_RANGE_DAYS, toLocalPeriod, toPeriod, toRange } from '../../src/domain/period.ts';
import type { PeriodInput, PeriodResult } from '../../src/domain/period.ts';

type Shown =
  { ok: true; startAt: string; endAt: string; isAllDay: boolean } | { ok: false; reason: string };

function show(r: PeriodResult): Shown {
  return r.ok
    ? {
        ok: true,
        startAt: r.startAt.toISOString(),
        endAt: r.endAt.toISOString(),
        isAllDay: r.isAllDay,
      }
    : { ok: false, reason: r.reason };
}

const seoul = 'Asia/Seoul';

interface Row {
  name: string;
  input: PeriodInput;
  expected: Shown;
}

const rows: Row[] = [
  {
    name: 'BR-36 종일 2026-12-15 → 전날 15:00Z~당일 15:00Z (SC-05 R2)',
    input: { startDate: '2026-12-15', endDate: '2026-12-15', timeZone: seoul },
    expected: {
      ok: true,
      startAt: '2026-12-14T15:00:00.000Z',
      endAt: '2026-12-15T15:00:00.000Z',
      isAllDay: true,
    },
  },
  {
    name: 'BR-36 isAllDay true면 시간을 무시한다',
    input: {
      startDate: '2026-12-15',
      endDate: '2026-12-16',
      startTime: '14:00',
      endTime: '15:00',
      isAllDay: true,
      timeZone: seoul,
    },
    expected: {
      ok: true,
      startAt: '2026-12-14T15:00:00.000Z',
      endAt: '2026-12-16T15:00:00.000Z',
      isAllDay: true,
    },
  },
  {
    name: 'BR-07a 시간 지정 2026-12-10 14:00~15:00',
    input: {
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '14:00',
      endTime: '15:00',
      timeZone: seoul,
    },
    expected: {
      ok: true,
      startAt: '2026-12-10T05:00:00.000Z',
      endAt: '2026-12-10T06:00:00.000Z',
      isAllDay: false,
    },
  },
  {
    name: 'BR-07b 종료가 시작보다 1분 앞서면 실패',
    input: {
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '14:00',
      endTime: '13:59',
      timeZone: seoul,
    },
    expected: { ok: false, reason: 'END_BEFORE_START' },
  },
  {
    name: 'BR-07b 종료 = 시작은 허용',
    input: {
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '14:00',
      endTime: '14:00',
      timeZone: seoul,
    },
    expected: {
      ok: true,
      startAt: '2026-12-10T05:00:00.000Z',
      endAt: '2026-12-10T05:00:00.000Z',
      isAllDay: false,
    },
  },
  {
    name: 'SC-06 E1 반복 종료일이 시작일보다 앞서면 실패 (until < start)',
    input: {
      startDate: '2027-01-31',
      endDate: '2027-01-31',
      recurrenceUntil: '2027-01-30',
      timeZone: seoul,
    },
    expected: { ok: false, reason: 'UNTIL_BEFORE_START' },
  },
  {
    name: 'SC-06 E1 반복 종료일 = 시작일은 허용',
    input: {
      startDate: '2027-01-31',
      endDate: '2027-01-31',
      recurrenceUntil: '2027-01-31',
      timeZone: seoul,
    },
    expected: {
      ok: true,
      startAt: '2027-01-30T15:00:00.000Z',
      endAt: '2027-01-31T15:00:00.000Z',
      isAllDay: true,
    },
  },
  {
    name: 'BR-07a 없는 날짜는 실패',
    input: { startDate: '2027-02-30', endDate: '2027-03-01', timeZone: seoul },
    expected: { ok: false, reason: 'INVALID_DATE' },
  },
  {
    name: 'BR-07a 잘못된 시각 형식은 실패',
    input: {
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '25:00',
      endTime: '26:00',
      timeZone: seoul,
    },
    expected: { ok: false, reason: 'INVALID_DATE' },
  },
  {
    name: 'EQ-01 DST 날의 종일은 23시간',
    input: { startDate: '2027-03-14', endDate: '2027-03-14', timeZone: 'America/New_York' },
    expected: {
      ok: true,
      startAt: '2027-03-14T05:00:00.000Z',
      endAt: '2027-03-15T04:00:00.000Z',
      isAllDay: true,
    },
  },
];

describe('toPeriod', () => {
  for (const row of rows) {
    it(row.name, () => {
      assert.deepEqual(show(toPeriod(row.input)), row.expected);
    });
  }
});

describe('toLocalPeriod', () => {
  it('AQ-API-05 종일 endDate는 endAt 전날', () => {
    const one = {
      startAt: new Date('2026-12-14T15:00:00Z'),
      endAt: new Date('2026-12-15T15:00:00Z'),
    };
    assert.deepEqual(toLocalPeriod({ ...one, isAllDay: true, timeZone: seoul }), {
      startDate: '2026-12-15',
      endDate: '2026-12-15',
      startTime: null,
      endTime: null,
    });
    const multi = {
      startAt: new Date('2026-12-14T15:00:00Z'),
      endAt: new Date('2026-12-17T15:00:00Z'),
    };
    assert.deepEqual(toLocalPeriod({ ...multi, isAllDay: true, timeZone: seoul }), {
      startDate: '2026-12-15',
      endDate: '2026-12-17',
      startTime: null,
      endTime: null,
    });
  });

  it('AQ-API-05 시간 지정은 HH:mm', () => {
    assert.deepEqual(
      toLocalPeriod({
        startAt: new Date('2026-12-10T05:00:00Z'),
        endAt: new Date('2026-12-10T06:05:00Z'),
        isAllDay: false,
        timeZone: seoul,
      }),
      { startDate: '2026-12-10', endDate: '2026-12-10', startTime: '14:00', endTime: '15:05' },
    );
    // 자정을 넘기는 일정, 한 자리 시각은 0 패딩
    assert.deepEqual(
      toLocalPeriod({
        startAt: new Date('2026-12-10T14:30:00Z'),
        endAt: new Date('2026-12-10T21:00:00Z'),
        isAllDay: false,
        timeZone: seoul,
      }),
      { startDate: '2026-12-10', endDate: '2026-12-11', startTime: '23:30', endTime: '06:00' },
    );
  });

  it('AQ-API-05 toPeriod→toLocalPeriod 왕복', () => {
    const inputs: PeriodInput[] = [
      { startDate: '2026-12-15', endDate: '2026-12-15', timeZone: seoul },
      { startDate: '2026-12-15', endDate: '2026-12-20', timeZone: seoul },
      {
        startDate: '2026-12-10',
        endDate: '2026-12-11',
        startTime: '23:30',
        endTime: '00:15',
        timeZone: seoul,
      },
      { startDate: '2027-03-14', endDate: '2027-03-15', timeZone: 'America/New_York' },
      {
        startDate: '2027-03-14',
        endDate: '2027-03-14',
        startTime: '09:00',
        endTime: '10:00',
        timeZone: 'America/New_York',
      },
    ];
    for (const input of inputs) {
      const p = toPeriod(input);
      assert.ok(p.ok);
      const local = toLocalPeriod({ ...p, timeZone: input.timeZone });
      assert.deepEqual(local, {
        startDate: input.startDate,
        endDate: input.endDate,
        startTime: p.isAllDay ? null : (input.startTime ?? null),
        endTime: p.isAllDay ? null : (input.endTime ?? null),
      });
    }
  });

  it('EQ-01 DST 날 종일 역변환', () => {
    // 23시간짜리 날(봄): endAt - 24h로 계산하면 전날로 틀어진다
    assert.deepEqual(
      toLocalPeriod({
        startAt: new Date('2027-03-14T05:00:00Z'),
        endAt: new Date('2027-03-15T04:00:00Z'),
        isAllDay: true,
        timeZone: 'America/New_York',
      }),
      { startDate: '2027-03-14', endDate: '2027-03-14', startTime: null, endTime: null },
    );
    // 25시간짜리 날(가을)
    assert.deepEqual(
      toLocalPeriod({
        startAt: new Date('2027-11-07T04:00:00Z'),
        endAt: new Date('2027-11-08T05:00:00Z'),
        isAllDay: true,
        timeZone: 'America/New_York',
      }),
      { startDate: '2027-11-07', endDate: '2027-11-07', startTime: null, endTime: null },
    );
  });
});

describe('toRange', () => {
  function showRange(r: ReturnType<typeof toRange>): unknown {
    return r.ok ? { ok: true, from: r.from.toISOString(), to: r.to.toISOString() } : r;
  }

  it('S-08 toRange 42일 ok, 43일 RANGE_TOO_LONG, from=to·from>to RANGE_EMPTY', () => {
    assert.equal(MAX_RANGE_DAYS, 42);
    assert.equal(toRange('2027-01-01', '2027-02-12', seoul).ok, true); // 42일
    assert.deepEqual(toRange('2027-01-01', '2027-02-13', seoul), {
      ok: false,
      reason: 'RANGE_TOO_LONG',
    }); // 43일
    assert.deepEqual(toRange('2027-01-01', '2027-01-01', seoul), {
      ok: false,
      reason: 'RANGE_EMPTY',
    });
    assert.deepEqual(toRange('2027-01-02', '2027-01-01', seoul), {
      ok: false,
      reason: 'RANGE_EMPTY',
    });
    assert.equal(toRange('2027-01-01', '2027-01-02', seoul).ok, true); // 1일은 허용
    // 일수는 달력 날짜 기준이라 DST를 지나도 42일은 ok
    assert.equal(toRange('2027-03-01', '2027-04-12', 'America/New_York').ok, true);
    assert.deepEqual(toRange('2027-02-30', '2027-03-10', seoul), {
      ok: false,
      reason: 'INVALID_DATE',
    });
    assert.deepEqual(toRange('2027-01-01', 'garbage', seoul), {
      ok: false,
      reason: 'INVALID_DATE',
    });
  });

  it('S-13 toRange는 X-Timezone 자정 기준', () => {
    assert.deepEqual(showRange(toRange('2027-01-01', '2027-01-08', seoul)), {
      ok: true,
      from: '2026-12-31T15:00:00.000Z',
      to: '2027-01-07T15:00:00.000Z',
    });
    assert.deepEqual(showRange(toRange('2027-01-01', '2027-01-08', 'America/New_York')), {
      ok: true,
      from: '2027-01-01T05:00:00.000Z',
      to: '2027-01-08T05:00:00.000Z',
    });
  });

  it('SC-10 toRange toInclusive: 같은 날 OK(to는 다음 날 자정), from>to RANGE_EMPTY', () => {
    assert.deepEqual(showRange(toRange('2027-02-01', '2027-02-01', seoul, { toInclusive: true })), {
      ok: true,
      from: '2027-01-31T15:00:00.000Z',
      to: '2027-02-01T15:00:00.000Z',
    });
    assert.deepEqual(showRange(toRange('2027-02-01', '2027-02-28', seoul, { toInclusive: true })), {
      ok: true,
      from: '2027-01-31T15:00:00.000Z',
      to: '2027-02-28T15:00:00.000Z',
    });
    assert.deepEqual(toRange('2027-02-02', '2027-02-01', seoul, { toInclusive: true }), {
      ok: false,
      reason: 'RANGE_EMPTY',
    });
    assert.deepEqual(toRange('2027-02-30', '2027-03-01', seoul, { toInclusive: true }), {
      ok: false,
      reason: 'INVALID_DATE',
    });
  });

  it('S-08 toRange maxDays: Infinity면 1년 범위도 ok, 기본은 42일 상한', () => {
    const opts = { toInclusive: true, maxDays: Infinity };
    assert.equal(toRange('2027-01-01', '2027-12-31', seoul, opts).ok, true);
    assert.deepEqual(toRange('2027-01-01', '2027-12-31', seoul, { toInclusive: true }), {
      ok: false,
      reason: 'RANGE_TOO_LONG',
    });
  });
});

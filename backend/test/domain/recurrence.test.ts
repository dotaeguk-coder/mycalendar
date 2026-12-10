import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { expandOccurrences, hasOccurrenceIn } from '../../src/domain/recurrence.ts';
import type { Frequency, ScheduleTiming } from '../../src/domain/period.ts';

const seoul = 'Asia/Seoul';

/** KST 자정(해당 날짜 00:00+09:00)의 Date. */
const kst = (date: string): Date => new Date(`${date}T00:00:00+09:00`);
const utc = (iso: string): Date => new Date(iso);

function timing(
  start: string,
  end: string,
  frequency: Frequency | null,
  until: string | null,
  timeZone: string = seoul,
): ScheduleTiming {
  return {
    startAt: utc(start),
    endAt: utc(end),
    timeZone,
    recurrenceFrequency: frequency,
    recurrenceUntil: until,
  };
}

/** 2027-01-10 09:00~10:00 KST */
const at0910 = (frequency: Frequency | null, until: string | null = null): ScheduleTiming =>
  timing('2027-01-10T00:00:00.000Z', '2027-01-10T01:00:00.000Z', frequency, until);

/** 시작 시각(ISO) 목록. */
function starts(s: ScheduleTiming, from: Date, to: Date): string[] {
  return expandOccurrences(s, from, to).map((o) => o.startAt.toISOString());
}

const monthEnd = timing(
  '2027-01-30T15:00:00.000Z',
  '2027-01-31T15:00:00.000Z',
  'MONTHLY',
  '2027-06-30',
);

interface Row {
  name: string;
  s: ScheduleTiming;
  from: Date;
  to: Date;
  expected: string[];
}

const rows: Row[] = [
  {
    name: 'BR-11 DAILY 기본 전개',
    s: at0910('DAILY'),
    from: kst('2027-01-10'),
    to: kst('2027-01-13'),
    expected: ['2027-01-10T00:00:00.000Z', '2027-01-11T00:00:00.000Z', '2027-01-12T00:00:00.000Z'],
  },
  {
    name: 'BR-11 WEEKLY 기본 전개',
    s: at0910('WEEKLY'),
    from: kst('2027-01-10'),
    to: kst('2027-02-01'),
    expected: [
      '2027-01-10T00:00:00.000Z',
      '2027-01-17T00:00:00.000Z',
      '2027-01-24T00:00:00.000Z',
      '2027-01-31T00:00:00.000Z',
    ],
  },
  {
    name: 'BR-11 MONTHLY 기본 전개',
    s: at0910('MONTHLY'),
    from: kst('2027-01-01'),
    to: kst('2027-04-01'),
    expected: ['2027-01-10T00:00:00.000Z', '2027-02-10T00:00:00.000Z', '2027-03-10T00:00:00.000Z'],
  },
  {
    name: 'BR-11 YEARLY 기본 전개',
    s: at0910('YEARLY'),
    from: kst('2027-01-01'),
    to: kst('2030-01-01'),
    expected: ['2027-01-10T00:00:00.000Z', '2028-01-10T00:00:00.000Z', '2029-01-10T00:00:00.000Z'],
  },
  {
    name: 'BR-40 매월 31일은 없는 달을 건너뛴다 (SC-06 R2)',
    s: monthEnd,
    from: kst('2027-01-01'),
    to: kst('2027-08-01'),
    expected: ['2027-01-30T15:00:00.000Z', '2027-03-30T15:00:00.000Z', '2027-05-30T15:00:00.000Z'],
  },
  {
    name: 'BR-40 매년 2월 29일은 윤년에만',
    s: timing('2028-02-28T15:00:00.000Z', '2028-02-29T15:00:00.000Z', 'YEARLY', null),
    from: kst('2028-01-01'),
    to: kst('2033-01-01'),
    expected: ['2028-02-28T15:00:00.000Z', '2032-02-28T15:00:00.000Z'],
  },
  {
    name: 'BR-39 종료일 당일 시작 회차는 포함, 다음 날 이후 없음 (PA-12)',
    s: at0910('DAILY', '2027-01-12'),
    from: kst('2027-01-01'),
    to: kst('2027-02-01'),
    expected: ['2027-01-10T00:00:00.000Z', '2027-01-11T00:00:00.000Z', '2027-01-12T00:00:00.000Z'],
  },
  {
    name: 'BR-13 범위 밖이면 0건 (반복 시작 전)',
    s: at0910('DAILY'),
    from: kst('2027-01-01'),
    to: kst('2027-01-10'),
    expected: [],
  },
  {
    name: 'BR-13 범위 밖이면 0건 (until 이후)',
    s: at0910('DAILY', '2027-01-12'),
    from: kst('2027-01-13'),
    to: kst('2027-02-01'),
    expected: [],
  },
  {
    name: 'BR-13 범위 시작 전에 시작해 걸친 회차는 포함',
    s: timing('2026-12-31T15:00:00.000Z', '2027-01-03T15:00:00.000Z', 'MONTHLY', null),
    from: kst('2027-02-02'),
    to: kst('2027-02-10'),
    expected: ['2027-01-31T15:00:00.000Z'],
  },
  {
    name: 'BR-13 반복 아닌 일정은 겹치면 1건',
    s: at0910(null),
    from: kst('2027-01-10'),
    to: kst('2027-01-11'),
    expected: ['2027-01-10T00:00:00.000Z'],
  },
  {
    name: 'BR-13 반복 아닌 일정은 겹치지 않으면 0건',
    s: at0910(null),
    from: kst('2027-01-11'),
    to: kst('2027-01-12'),
    expected: [],
  },
  {
    name: 'BR-13 반복 아닌 일정의 끝이 from과 같으면 제외',
    s: at0910(null),
    from: utc('2027-01-10T01:00:00.000Z'),
    to: kst('2027-01-12'),
    expected: [],
  },
  {
    name: 'BR-13 0길이 일정은 start = from이면 1건',
    s: timing('2027-01-10T00:00:00.000Z', '2027-01-10T00:00:00.000Z', null, null),
    from: utc('2027-01-10T00:00:00.000Z'),
    to: kst('2027-01-12'),
    expected: ['2027-01-10T00:00:00.000Z'],
  },
  {
    name: 'EQ-01 DST를 넘어도 로컬 09:00 유지',
    s: timing(
      '2027-03-07T14:00:00.000Z',
      '2027-03-07T15:00:00.000Z',
      'WEEKLY',
      null,
      'America/New_York',
    ),
    from: utc('2027-03-07T05:00:00.000Z'),
    to: utc('2027-03-15T04:00:00.000Z'),
    expected: ['2027-03-07T14:00:00.000Z', '2027-03-14T13:00:00.000Z'],
  },
];

describe('expandOccurrences', () => {
  for (const row of rows) {
    it(row.name, () => {
      assert.deepEqual(starts(row.s, row.from, row.to), row.expected);
    });
  }

  it('BR-40 건너뛴 달 회차의 종료는 시작 + 1일 (종일)', () => {
    const occ = expandOccurrences(monthEnd, kst('2027-01-01'), kst('2027-08-01'));
    assert.deepEqual(
      occ.map((o) => o.endAt.toISOString()),
      ['2027-01-31T15:00:00.000Z', '2027-03-31T15:00:00.000Z', '2027-05-31T15:00:00.000Z'],
    );
  });

  it('SC-06 R3 매주 무기한 "운동"은 어느 달이든 화요일 07:00 KST', () => {
    const workout = timing('2026-11-30T22:00:00.000Z', '2026-11-30T23:00:00.000Z', 'WEEKLY', null);
    const months = [
      ['2027-03-01', '2027-04-01'],
      ['2030-07-01', '2030-08-01'],
      ['2126-12-01', '2127-01-01'],
    ] as const;
    for (const [from, to] of months) {
      const occ = expandOccurrences(workout, kst(from), kst(to));
      assert.equal(occ.length, 5, from);
      for (const o of occ) {
        const z = Temporal.Instant.fromEpochMilliseconds(o.startAt.getTime()).toZonedDateTimeISO(
          seoul,
        );
        assert.equal(z.dayOfWeek, 2, o.startAt.toISOString());
        assert.equal(z.hour, 7);
        assert.equal(z.minute, 0);
        assert.equal(o.endAt.getTime() - o.startAt.getTime(), 3_600_000);
      }
    }
  });

  it('NFR-04 매일 무기한을 100년 뒤 42일 범위로 → 정확히 42건', () => {
    const daily = timing('2026-11-30T22:00:00.000Z', '2026-11-30T23:00:00.000Z', 'DAILY', null);
    const from = utc('2126-12-01T00:00:00.000Z');
    const to = new Date(from.getTime() + 42 * 86_400_000);
    assert.equal(expandOccurrences(daily, from, to).length, 42);
  });

  it('BR-47 expandOccurrences limit은 그 건수에서 멈춘다', () => {
    const daily = timing('2026-11-30T22:00:00.000Z', '2026-11-30T23:00:00.000Z', 'DAILY', null);
    const from = utc('2027-01-01T00:00:00.000Z');
    const to = utc('2027-03-01T00:00:00.000Z');
    assert.equal(expandOccurrences(daily, from, to, 3).length, 3);
    assert.equal(expandOccurrences(daily, from, to, 1).length, 1);
    assert.equal(expandOccurrences(daily, from, to).length, 59);
    assert.equal(expandOccurrences(daily, from, to, 1000).length, 59);
  });
});

describe('hasOccurrenceIn', () => {
  it('BR-47 2027년 2월에는 "월말 정산" 회차 없음 (SC-10 R3)', () => {
    assert.equal(
      hasOccurrenceIn(monthEnd, utc('2027-01-31T15:00:00.000Z'), utc('2027-02-28T15:00:00.000Z')),
      false,
    );
  });

  it('BR-47 2027년 3월에는 있음 (SC-10 R4)', () => {
    assert.equal(
      hasOccurrenceIn(monthEnd, utc('2027-02-28T15:00:00.000Z'), utc('2027-03-31T15:00:00.000Z')),
      true,
    );
  });

  it('BR-47 hasOccurrenceIn은 100년 범위 DAILY도 true(limit 1)', () => {
    const daily = timing('2026-11-30T22:00:00.000Z', '2026-11-30T23:00:00.000Z', 'DAILY', null);
    assert.equal(
      hasOccurrenceIn(daily, utc('2027-01-01T00:00:00.000Z'), utc('2127-01-01T00:00:00.000Z')),
      true,
    );
  });
});

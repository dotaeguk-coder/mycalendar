import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getProgressStatus } from '../../src/domain/progress-status.ts';
import type { ProgressStatus } from '../../src/domain/progress-status.ts';
import type { ScheduleTiming } from '../../src/domain/period.ts';

type Subject = ScheduleTiming & { isCompleted: boolean };

const seoul = 'Asia/Seoul';

function make(overrides: Partial<Subject>): Subject {
  return {
    startAt: new Date('2026-12-10T05:00:00.000Z'),
    endAt: new Date('2026-12-10T06:00:00.000Z'),
    timeZone: seoul,
    recurrenceFrequency: null,
    recurrenceUntil: null,
    isCompleted: false,
    ...overrides,
  };
}

const single = make({});
const allDayY = make({
  startAt: new Date('2026-12-06T15:00:00.000Z'),
  endAt: new Date('2026-12-09T15:00:00.000Z'),
});
const weeklyForever = make({
  startAt: new Date('2026-11-30T22:00:00.000Z'),
  endAt: new Date('2026-11-30T23:00:00.000Z'),
  recurrenceFrequency: 'WEEKLY',
});
const monthEnd = make({
  startAt: new Date('2027-01-30T15:00:00.000Z'),
  endAt: new Date('2027-01-31T15:00:00.000Z'),
  recurrenceFrequency: 'MONTHLY',
  recurrenceUntil: '2027-06-30',
});

interface Row {
  name: string;
  subject: Subject;
  now: string;
  expected: ProgressStatus;
}

const rows: Row[] = [
  {
    name: 'BR-31 now = 시작 → IN_PROGRESS',
    subject: single,
    now: '2026-12-10T05:00:00.000Z',
    expected: 'IN_PROGRESS',
  },
  {
    name: 'BR-32 now = 종료 → OVERDUE',
    subject: single,
    now: '2026-12-10T06:00:00.000Z',
    expected: 'OVERDUE',
  },
  {
    name: 'BR-30 now < 시작 → NOT_STARTED',
    subject: single,
    now: '2026-12-10T04:59:00.000Z',
    expected: 'NOT_STARTED',
  },
  {
    name: 'BR-29 완료 표시면 기간과 무관하게 COMPLETED (시작 전)',
    subject: make({ isCompleted: true }),
    now: '2026-12-10T04:59:00.000Z',
    expected: 'COMPLETED',
  },
  {
    name: 'BR-29 완료 표시면 기간과 무관하게 COMPLETED (종료 후)',
    subject: make({ isCompleted: true }),
    now: '2026-12-10T07:00:00.000Z',
    expected: 'COMPLETED',
  },
  {
    name: 'BR-33 완료 해제 시 기간으로 재판정',
    subject: make({ isCompleted: false }),
    now: '2026-12-10T07:00:00.000Z',
    expected: 'OVERDUE',
  },
  {
    name: 'SC-09 A1 종일 Y 12-09 23:59 KST → IN_PROGRESS',
    subject: allDayY,
    now: '2026-12-09T14:59:00.000Z',
    expected: 'IN_PROGRESS',
  },
  {
    name: 'SC-09 A1 종일 Y 12-10 00:00 KST → OVERDUE',
    subject: allDayY,
    now: '2026-12-09T15:00:00.000Z',
    expected: 'OVERDUE',
  },
  {
    name: 'BR-34 무기한 매주, 100년 뒤에도 OVERDUE 아님 (SC-06 R4)',
    subject: weeklyForever,
    now: '2126-12-09T00:00:00.000Z',
    expected: 'IN_PROGRESS',
  },
  {
    name: 'BR-30 반복 일정도 첫 회차 시작 전이면 NOT_STARTED',
    subject: weeklyForever,
    now: '2026-11-30T21:59:00.000Z',
    expected: 'NOT_STARTED',
  },
  {
    name: 'PA-12 반복 종료일 당일 끝까지 진행 중',
    subject: monthEnd,
    now: '2027-06-30T14:59:00.000Z',
    expected: 'IN_PROGRESS',
  },
  {
    name: 'PA-12 종료일이 지난 반복 → OVERDUE',
    subject: monthEnd,
    now: '2027-06-30T15:00:00.000Z',
    expected: 'OVERDUE',
  },
];

describe('getProgressStatus', () => {
  for (const row of rows) {
    it(row.name, () => {
      assert.equal(getProgressStatus(row.subject, new Date(row.now)), row.expected);
    });
  }
});

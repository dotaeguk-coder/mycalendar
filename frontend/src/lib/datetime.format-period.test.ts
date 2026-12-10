import { describe, expect, it } from 'vitest';
import { formatPeriod } from './datetime';
import { recurrenceText, scheduleCountText } from './labels';

const base = {
  startDate: '2026-12-10',
  endDate: '2026-12-10',
  startTime: null,
  endTime: null,
  isAllDay: false,
};

describe('formatPeriod', () => {
  it('FR-12 시간 일정 같은 날', () => {
    expect(formatPeriod({ ...base, startTime: '14:00', endTime: '15:00' })).toBe(
      '2026-12-10 14:00 ~ 15:00',
    );
  });

  it('FR-12 시간 일정 여러 날', () => {
    expect(
      formatPeriod({
        ...base,
        startDate: '2026-12-14',
        endDate: '2026-12-15',
        startTime: '09:00',
        endTime: '18:00',
      }),
    ).toBe('2026-12-14 09:00 ~ 2026-12-15 18:00');
  });

  it('BR-36 종일 하루', () => {
    expect(
      formatPeriod({ ...base, startDate: '2026-12-15', endDate: '2026-12-15', isAllDay: true }),
    ).toBe('2026-12-15 종일');
  });

  it('BR-36 종일 여러 날', () => {
    expect(
      formatPeriod({ ...base, startDate: '2026-12-15', endDate: '2026-12-17', isAllDay: true }),
    ).toBe('2026-12-15 ~ 2026-12-17 종일');
  });
});

describe('labels', () => {
  it('scheduleCountText', () => {
    expect(scheduleCountText(3)).toBe('일정 3건');
  });

  it('FR-11 recurrenceText', () => {
    expect(recurrenceText({ frequency: 'WEEKLY', until: null })).toBe('매주 · 무기한');
    expect(recurrenceText({ frequency: 'MONTHLY', until: '2027-06-30' })).toBe(
      '매월 · 2027-06-30까지',
    );
  });
});

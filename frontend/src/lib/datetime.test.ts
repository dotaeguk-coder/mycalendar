import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatTime, getBrowserTimeZone } from './datetime';

const SEOUL = 'Asia/Seoul';
const NY = 'America/New_York';

describe('NFR-09 datetime', () => {
  it('NFR-09 getBrowserTimeZone은 유효한 IANA 이름을 반환한다', () => {
    const tz = getBrowserTimeZone();
    expect(tz).toMatch(/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)*$/);
    expect(() => new Intl.DateTimeFormat('en-US', { timeZone: tz })).not.toThrow();
  });

  it('NFR-09 formatDateTime은 타임존에 따라 다른 시각을 보여 준다', () => {
    const iso = '2026-01-01T00:00:00Z';
    expect(formatDateTime(iso, SEOUL)).toBe('2026-01-01 09:00');
    expect(formatDateTime(iso, NY)).toBe('2025-12-31 19:00');
  });

  it('NFR-09 formatTime은 24시간제이고 자정은 00:00이다', () => {
    expect(formatTime('2026-01-01T15:00:00Z', SEOUL)).toBe('00:00');
    expect(formatTime('2026-01-01T14:59:00Z', SEOUL)).toBe('23:59');
    expect(formatTime('2026-01-01T13:05:00Z', SEOUL)).toBe('22:05');
  });

  it('NFR-09 formatDate는 타임존 자정 경계에서 날짜가 갈린다', () => {
    expect(formatDate('2026-03-10T14:59:59Z', SEOUL)).toBe('2026-03-10');
    expect(formatDate('2026-03-10T15:00:00Z', SEOUL)).toBe('2026-03-11');
    expect(formatDate('2026-03-10T15:00:00Z', NY)).toBe('2026-03-10');
  });

  it('NFR-09 Date 객체도 받는다', () => {
    expect(formatDateTime(new Date(Date.UTC(2026, 5, 15, 3, 4)), SEOUL)).toBe('2026-06-15 12:04');
  });

  it('NFR-09 타임존을 생략하면 브라우저 타임존을 쓴다', () => {
    const iso = '2026-07-01T12:34:00Z';
    const tz = getBrowserTimeZone();
    expect(formatDate(iso)).toBe(formatDate(iso, tz));
    expect(formatTime(iso)).toBe(formatTime(iso, tz));
    expect(formatDateTime(iso)).toBe(formatDateTime(iso, tz));
  });

  it('NFR-09 잘못된 입력은 빈 문자열이다', () => {
    for (const bad of ['not-a-date', '', new Date(Number.NaN)]) {
      expect(formatDate(bad, SEOUL)).toBe('');
      expect(formatTime(bad, SEOUL)).toBe('');
      expect(formatDateTime(bad, SEOUL)).toBe('');
    }
  });
});

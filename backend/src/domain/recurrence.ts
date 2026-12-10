import { toDate, toLocal } from './period.ts';
import type { ScheduleTiming } from './period.ts';

export interface Occurrence {
  startAt: Date;
  endAt: Date;
}

// BR-13: [from, to)와 겹치는 회차. 0길이 회차는 from <= start < to면 포함.
function overlaps(start: Date, end: Date, from: Date, to: Date): boolean {
  return start < to && (end > from || start >= from);
}

// BR-11, BR-13, BR-39, BR-40, NFR-04
export function expandOccurrences(
  s: ScheduleTiming,
  from: Date,
  to: Date,
  limit = Infinity,
): Occurrence[] {
  if (!s.recurrenceFrequency) {
    return overlaps(s.startAt, s.endAt, from, to) ? [{ startAt: s.startAt, endAt: s.endAt }] : [];
  }

  const tz = s.timeZone;
  const sLocal = toLocal(s.startAt, tz);
  const span = sLocal.until(toLocal(s.endAt, tz), { largestUnit: 'day' }); // EQ-01: 로컬 기준 길이
  const sDate = sLocal.toPlainDate();
  const time = sLocal.toPlainTime();
  const until = s.recurrenceUntil ? Temporal.PlainDate.from(s.recurrenceUntil) : null;

  const byDay = s.recurrenceFrequency === 'DAILY' || s.recurrenceFrequency === 'WEEKLY';
  const step = { DAILY: 1, WEEKLY: 7, MONTHLY: 1, YEARLY: 12 }[s.recurrenceFrequency];

  // NFR-04: 범위 시작 직전 회차로 점프 (원본에서 직접 계산하므로 순회 비용은 범위 길이에 비례)
  const d = toLocal(from, tz)
    .toPlainDate()
    .subtract({ days: span.days + 1 });
  const diff = byDay
    ? sDate.until(d, { largestUnit: 'day' }).days
    : (d.year - sDate.year) * 12 + (d.month - sDate.month);
  let n = Math.max(0, Math.floor(diff / step));

  const result: Occurrence[] = [];
  for (; ; n++) {
    let date: Temporal.PlainDate;
    let skip = false;
    if (byDay) {
      date = sDate.add({ days: n * step });
    } else {
      const ym = Temporal.PlainYearMonth.from(sDate).add({ months: n * step });
      skip = sDate.day > ym.daysInMonth; // BR-40: 없는 날짜는 건너뜀
      date = ym.toPlainDate({ day: Math.min(sDate.day, ym.daysInMonth) });
    }
    // BR-39: 종료일 당일 시작 회차는 포함
    if (until && Temporal.PlainDate.compare(date, until) > 0) break;
    const local = date.toPlainDateTime(time);
    const startAt = toDate(local, tz);
    if (startAt >= to) break;
    if (skip) continue;
    const endAt = toDate(local.add(span), tz);
    if (overlaps(startAt, endAt, from, to)) {
      result.push({ startAt, endAt });
      if (result.length >= limit) break;
    }
  }
  return result;
}

// BR-47: 해당 기간에 회차가 하나라도 있는지
export function hasOccurrenceIn(s: ScheduleTiming, from: Date, to: Date): boolean {
  return expandOccurrences(s, from, to, 1).length > 0;
}

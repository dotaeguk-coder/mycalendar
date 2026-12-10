export const FREQUENCIES = ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY'] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export interface ScheduleTiming {
  startAt: Date;
  endAt: Date;
  timeZone: string;
  recurrenceFrequency: Frequency | null;
  /** 'YYYY-MM-DD', 일정 타임존 로컬 날짜 */
  recurrenceUntil: string | null;
}

export interface PeriodInput {
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  timeZone: string;
  recurrenceUntil?: string | null;
}

export type PeriodResult =
  | { ok: true; startAt: Date; endAt: Date; isAllDay: boolean }
  | { ok: false; reason: 'INVALID_DATE' | 'END_BEFORE_START' | 'UNTIL_BEFORE_START' };

/** 로컬 시각을 UTC 순간으로. PlainDate는 그날 00:00. DST 공백은 compatible(뒤로 밀림). */
export function toDate(local: Temporal.PlainDate | Temporal.PlainDateTime, timeZone: string): Date {
  return new Date(local.toZonedDateTime(timeZone).epochMilliseconds);
}

export function toLocal(d: Date, timeZone: string): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(d.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDateTime();
}

// BR-07a, BR-07b, BR-36, SC-06 E1
export function toPeriod(input: PeriodInput): PeriodResult {
  const { timeZone } = input;
  const allDay = Boolean(input.isAllDay) || !input.startTime || !input.endTime;
  try {
    const startDate = Temporal.PlainDate.from(input.startDate, { overflow: 'reject' });
    const endDate = Temporal.PlainDate.from(input.endDate, { overflow: 'reject' });
    const until = input.recurrenceUntil
      ? Temporal.PlainDate.from(input.recurrenceUntil, { overflow: 'reject' })
      : null;

    let startAt: Date;
    let endAt: Date;
    if (allDay) {
      // BR-36: 시작일 00:00 ~ 종료일 다음 날 00:00
      if (Temporal.PlainDate.compare(endDate, startDate) < 0) return fail('END_BEFORE_START');
      startAt = toDate(startDate, timeZone);
      endAt = toDate(endDate.add({ days: 1 }), timeZone);
    } else {
      const start = Temporal.PlainDateTime.from(`${input.startDate}T${input.startTime}`, {
        overflow: 'reject',
      });
      const end = Temporal.PlainDateTime.from(`${input.endDate}T${input.endTime}`, {
        overflow: 'reject',
      });
      if (Temporal.PlainDateTime.compare(end, start) < 0) return fail('END_BEFORE_START');
      startAt = toDate(start, timeZone);
      endAt = toDate(end, timeZone);
    }
    if (until && Temporal.PlainDate.compare(until, startDate) < 0) {
      return fail('UNTIL_BEFORE_START');
    }
    return { ok: true, startAt, endAt, isAllDay: allDay };
  } catch (e) {
    if (e instanceof RangeError) return fail('INVALID_DATE');
    throw e;
  }
}

function fail(reason: Extract<PeriodResult, { ok: false }>['reason']): PeriodResult {
  return { ok: false, reason };
}

export interface LocalPeriod {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
}

// toPeriod의 역변환. 종일은 endAt 로컬 날짜의 전날이 종료일(BR-36), 시간은 null.
export function toLocalPeriod(s: {
  startAt: Date;
  endAt: Date;
  isAllDay: boolean;
  timeZone: string;
}): LocalPeriod {
  const start = toLocal(s.startAt, s.timeZone);
  const end = toLocal(s.endAt, s.timeZone);
  if (s.isAllDay) {
    return {
      startDate: start.toPlainDate().toString(),
      endDate: end.toPlainDate().subtract({ days: 1 }).toString(),
      startTime: null,
      endTime: null,
    };
  }
  const hhmm = (t: Temporal.PlainDateTime): string =>
    t.toPlainTime().toString({ smallestUnit: 'minute' });
  return {
    startDate: start.toPlainDate().toString(),
    endDate: end.toPlainDate().toString(),
    startTime: hhmm(start),
    endTime: hhmm(end),
  };
}

export const MAX_RANGE_DAYS = 42; // NFR-04

export type RangeResult =
  | { ok: true; from: Date; to: Date }
  | { ok: false; reason: 'INVALID_DATE' | 'RANGE_EMPTY' | 'RANGE_TOO_LONG' };

// 조회 범위 [from 00:00, to 00:00)를 X-Timezone 기준 절대 시각으로. toInclusive면 to 당일까지 포함([from, to+1일)).
export function toRange(
  from: string,
  to: string,
  timeZone: string,
  opts: { toInclusive?: boolean; maxDays?: number } = {},
): RangeResult {
  const { toInclusive = false, maxDays = MAX_RANGE_DAYS } = opts;
  let f: Temporal.PlainDate;
  let t: Temporal.PlainDate;
  try {
    f = Temporal.PlainDate.from(from, { overflow: 'reject' });
    t = Temporal.PlainDate.from(to, { overflow: 'reject' });
  } catch (e) {
    if (e instanceof RangeError) return { ok: false, reason: 'INVALID_DATE' };
    throw e;
  }
  if (toInclusive) t = t.add({ days: 1 });
  const days = f.until(t, { largestUnit: 'day' }).days;
  if (days < 1) return { ok: false, reason: 'RANGE_EMPTY' };
  if (days > maxDays) return { ok: false, reason: 'RANGE_TOO_LONG' };
  return { ok: true, from: toDate(f, timeZone), to: toDate(t, timeZone) };
}

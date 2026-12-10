import { MESSAGES } from './labels.ts';
export function getBrowserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function parts(value: string | Date, timeZone: string): Record<string, string> | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    return Object.fromEntries(formatted.map((p) => [p.type, p.value]));
  } catch {
    return null; // 잘못된 타임존 이름
  }
}

function build(
  value: string | Date,
  timeZone: string,
  fmt: (p: Record<string, string>) => string,
): string {
  const p = parts(value, timeZone);
  return p ? fmt(p) : '';
}

export function formatDate(value: string | Date, timeZone = getBrowserTimeZone()): string {
  return build(value, timeZone, (p) => `${p.year}-${p.month}-${p.day}`);
}

export function formatTime(value: string | Date, timeZone = getBrowserTimeZone()): string {
  return build(value, timeZone, (p) => `${p.hour}:${p.minute}`);
}

export function formatDateTime(value: string | Date, timeZone = getBrowserTimeZone()): string {
  return build(value, timeZone, (p) => `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`);
}

// 서버가 준 로컬 날짜·시간을 그대로 조립한다(계산 없음).
export function formatPeriod(p: {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
}): string {
  const sameDay = p.startDate === p.endDate;
  const allDay = MESSAGES.ALL_DAY;
  if (p.isAllDay)
    return sameDay ? `${p.startDate} ${allDay}` : `${p.startDate} ~ ${p.endDate} ${allDay}`;
  return sameDay
    ? `${p.startDate} ${p.startTime} ~ ${p.endTime}`
    : `${p.startDate} ${p.startTime} ~ ${p.endDate} ${p.endTime}`;
}

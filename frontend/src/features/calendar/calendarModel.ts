import type {
  Category,
  Occurrence,
  ProgressStatus,
  Schedule,
  ScheduleUpdateRequest,
  UserSummary,
} from '../../api/types.ts';
import { formatDate, formatTime } from '../../lib/datetime.ts';
import { MESSAGES, PROGRESS_STATUS_LABEL } from '../../lib/labels.ts';
import { sharerColorVar } from '../../lib/sharerColor.ts';

export interface CalendarItem {
  id: string;
  scheduleId: string;
  title: string;
  isMine: boolean;
  icon: string | null;
  sharerName: string | null;
  color: string;
  textColor: string;
  allDay: boolean;
  start: string;
  end: string;
  startTime: string | null;
  timeText: string;
  dates: string[];
  isRecurring: boolean;
  progressStatus: ProgressStatus;
  label: string;
}

const DAY_MS = 86_400_000;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// 날짜 문자열 연산은 UTC 자정 기준으로만 한다(타임존·DST 영향 없음).
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => fromUtc(toUtc(date) + n * DAY_MS);

export type CalendarViewMode = 'month' | 'week' | 'day';
export interface MoveDelta {
  days: number;
  minutes: number;
}
export interface CalendarMove {
  scheduleId: string;
  isRecurring: boolean;
  delta: MoveDelta;
  revert(): void;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// 실제로 존재하는 날짜인 YYYY-MM-DD만 통과시킨다.
export function parseDate(value: string | null): string | null {
  if (value === null || !DATE_RE.test(value)) return null;
  const ms = toUtc(value);
  return Number.isNaN(ms) || fromUtc(ms) !== value ? null : value;
}

export function parseMonth(value: string | null, fallback: string): string {
  return value !== null && MONTH_RE.test(value) ? value : fallback;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function gridDates(month: string): string[] {
  const first = `${month}-01`;
  const start = addDays(first, -new Date(toUtc(first)).getUTCDay());
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function gridRange(month: string): { from: string; to: string } {
  const dates = gridDates(month);
  return { from: dates[0], to: addDays(dates[41], 1) };
}

// to는 제외(배타). 주는 일요일 시작(ST-13).
export function viewRange(view: CalendarViewMode, date: string): { from: string; to: string } {
  if (view === 'month') return gridRange(date.slice(0, 7));
  if (view === 'day') return { from: date, to: addDays(date, 1) };
  const from = addDays(date, -new Date(toUtc(date)).getUTCDay());
  return { from, to: addDays(from, 7) };
}

export function shiftView(view: CalendarViewMode, date: string, delta: 1 | -1): string {
  if (view === 'month') return `${shiftMonth(date.slice(0, 7), delta)}-01`;
  return addDays(date, view === 'week' ? 7 * delta : delta);
}

// 끈 이동량만큼 로컬 벽시계 기준으로 기간을 옮긴다. 반복 종료일도 시작일 이동 일수만큼 옮긴다(BR-14b).
export function shiftPeriod(s: Schedule, delta: MoveDelta): ScheduleUpdateRequest {
  if (s.isAllDay || s.startTime === null || s.endTime === null) {
    const startDate = addDays(s.startDate, delta.days);
    return withUntil(
      s,
      {
        startDate,
        endDate: addDays(s.endDate, delta.days),
        startTime: null,
        endTime: null,
        isAllDay: true,
      },
      delta.days,
    );
  }
  const move = (date: string, time: string) => {
    const ms = Date.parse(`${date}T${time}:00Z`) + delta.days * DAY_MS + delta.minutes * 60_000;
    const iso = new Date(ms).toISOString();
    return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
  };
  const start = move(s.startDate, s.startTime);
  const end = move(s.endDate, s.endTime);
  const startShift = Math.round((toUtc(start.date) - toUtc(s.startDate)) / DAY_MS);
  return withUntil(
    s,
    {
      startDate: start.date,
      endDate: end.date,
      startTime: start.time,
      endTime: end.time,
      isAllDay: false,
    },
    startShift,
  );
}

function withUntil(s: Schedule, base: ScheduleUpdateRequest, days: number): ScheduleUpdateRequest {
  return s.recurrence?.until
    ? {
        ...base,
        recurrence: { frequency: s.recurrence.frequency, until: addDays(s.recurrence.until, days) },
      }
    : base;
}

export function sharersOf(categories: Category[], occurrences: Occurrence[]): UserSummary[] {
  const byId = new Map<string, UserSummary>();
  for (const c of categories) if (!c.isMine) byId.set(c.owner.id, c.owner);
  for (const o of occurrences)
    if (!o.isMine && !byId.has(o.owner.id)) byId.set(o.owner.id, o.owner);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function toItem(o: Occurrence, sharerIds: string[], timeZone?: string): CalendarItem {
  const startDate = formatDate(o.startAt, timeZone);
  const lastMs = Math.max(Date.parse(o.startAt), Date.parse(o.endAt) - 1);
  const endDate = formatDate(new Date(lastMs), timeZone);
  const dates: string[] = [];
  for (let d = startDate; d <= endDate; d = addDays(d, 1)) dates.push(d);

  const startTime = o.isAllDay ? null : formatTime(o.startAt, timeZone);
  const timeText = o.isAllDay ? MESSAGES.ALL_DAY : `${startTime}~${formatTime(o.endAt, timeZone)}`;
  const color = o.isMine ? 'var(--ev-me)' : sharerColorVar(o.owner.id, sharerIds);
  const sharerName = o.isMine ? null : o.owner.displayName;
  const base = `${o.title}, ${timeText}, ${PROGRESS_STATUS_LABEL[o.progressStatus]}`;

  return {
    id: `${o.scheduleId}@${o.startAt}`,
    scheduleId: o.scheduleId,
    title: o.title,
    isMine: o.isMine,
    icon: o.isMine ? ([...o.category.name][0] ?? null) : null,
    sharerName,
    color,
    textColor: color === 'var(--sharer-2)' ? 'var(--c-text)' : 'var(--c-on-color)',
    allDay: o.isAllDay,
    start: o.isAllDay ? startDate : o.startAt,
    end: o.isAllDay ? addDays(endDate, 1) : o.endAt,
    startTime,
    timeText,
    dates,
    isRecurring: o.isRecurring,
    progressStatus: o.progressStatus,
    label: o.isMine ? base : `${sharerName} ${base}, ${MESSAGES.READ_ONLY}`,
  };
}

// 개수·순서는 서버 응답 그대로 유지한다(L-14).
export function toCalendarItems(
  occ: Occurrence[],
  sharerIds: string[],
  timeZone?: string,
): CalendarItem[] {
  return occ.map((o) => toItem(o, sharerIds, timeZone));
}

export function itemsOn(items: CalendarItem[], date: string): CalendarItem[] {
  return items.filter((i) => i.dates.includes(date));
}

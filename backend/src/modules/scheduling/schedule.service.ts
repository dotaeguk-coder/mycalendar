import type { PoolClient } from 'pg';
import { pool } from '../../db.ts';
import { expandOccurrences, hasOccurrenceIn } from '../../domain/recurrence.ts';
import { toLocalPeriod, toPeriod, toRange } from '../../domain/period.ts';
import type { Frequency, LocalPeriod, PeriodResult } from '../../domain/period.ts';
import { getProgressStatus } from '../../domain/progress-status.ts';
import type { ProgressStatus } from '../../domain/progress-status.ts';
import { matchesFilter, sortSchedules } from '../../domain/schedule-filter.ts';
import { AppError } from '../../http/app-error.ts';
import { deleteAllCategoriesOf, resolveScheduleCategoryId } from './category.repository.ts';
import {
  deleteAllSchedulesOf,
  deleteOwnSchedule,
  findVisibleSchedules,
  insertSchedule,
  updateOwnSchedule,
} from './schedule.repository.ts';
import type { ScheduleRow, SchedulePatch } from './schedule.repository.ts';
import { PERIOD_KEYS } from './schedule.schema.ts';
import type {
  CreateScheduleInput,
  ListQuery,
  OccurrenceQuery,
  UpdateScheduleInput,
} from './schedule.schema.ts';

interface Owner {
  id: string;
  displayName: string;
}
interface CategoryRef {
  id: string;
  name: string;
}

export interface ScheduleDto extends LocalPeriod {
  id: string;
  title: string;
  memo: string | null;
  startAt: Date;
  endAt: Date;
  isAllDay: boolean;
  timeZone: string;
  recurrence: { frequency: Frequency; until: string | null } | null;
  isCompleted: boolean;
  progressStatus: ProgressStatus;
  isMine: boolean;
  owner: Owner;
  category: CategoryRef;
  createdAt: Date;
  updatedAt: Date;
}

export interface OccurrenceDto {
  scheduleId: string;
  title: string;
  startAt: Date;
  endAt: Date;
  isAllDay: boolean;
  isRecurring: boolean;
  progressStatus: ProgressStatus;
  isMine: boolean;
  owner: Owner;
  category: CategoryRef;
}

const PERIOD_MESSAGES = {
  INVALID_DATE: '날짜가 올바르지 않습니다.',
  END_BEFORE_START: '종료는 시작보다 빠를 수 없습니다.',
  UNTIL_BEFORE_START: '반복 종료일은 시작일보다 빠를 수 없습니다.',
} as const;
const RANGE_MESSAGES = {
  INVALID_DATE: '날짜가 올바르지 않습니다.',
  RANGE_EMPTY: '종료일은 시작일보다 뒤여야 합니다.',
  RANGE_TOO_LONG: '조회 범위는 최대 42일입니다.',
} as const;

function toScheduleDto(row: ScheduleRow, now: Date): ScheduleDto {
  return {
    id: row.id,
    title: row.title,
    memo: row.memo,
    startAt: row.startAt,
    endAt: row.endAt,
    isAllDay: row.isAllDay,
    timeZone: row.timeZone,
    ...toLocalPeriod(row),
    recurrence: row.recurrenceFrequency
      ? { frequency: row.recurrenceFrequency, until: row.recurrenceUntil }
      : null,
    isCompleted: row.isCompleted,
    progressStatus: getProgressStatus(row, now),
    isMine: row.isMine,
    owner: { id: row.ownerId, displayName: row.ownerDisplayName },
    category: { id: row.categoryId, name: row.categoryName },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function okPeriod(r: PeriodResult): Extract<PeriodResult, { ok: true }> {
  if (!r.ok) throw new AppError('VALIDATION_ERROR', PERIOD_MESSAGES[r.reason]);
  return r;
}

async function categoryOrThrow(userId: string, categoryId: string | null): Promise<string> {
  const id = await resolveScheduleCategoryId(pool, userId, categoryId);
  if (id === null) throw new AppError('CATEGORY_NOT_FOUND');
  return id;
}

// D-6: 열람 불가·없음은 404, 열람만 가능하면 403
async function findWritable(userId: string, scheduleId: string): Promise<ScheduleRow> {
  const row = (await findVisibleSchedules(pool, userId, { scheduleId }))[0];
  if (!row) throw new AppError('SCHEDULE_NOT_FOUND');
  if (!row.isMine) throw new AppError('SCHEDULE_READ_ONLY');
  return row;
}

export async function getSchedule(userId: string, scheduleId: string): Promise<ScheduleDto> {
  const row = (await findVisibleSchedules(pool, userId, { scheduleId }))[0];
  if (!row) throw new AppError('SCHEDULE_NOT_FOUND');
  return toScheduleDto(row, new Date());
}

export async function createSchedule(
  userId: string,
  timeZone: string,
  input: CreateScheduleInput,
): Promise<ScheduleDto> {
  const recurrenceUntil = input.recurrence ? (input.recurrence.until ?? null) : null;
  const period = okPeriod(toPeriod({ ...input, timeZone, recurrenceUntil }));
  const categoryId = await categoryOrThrow(userId, input.categoryId ?? null);
  // shortcut: 카테고리 확인과 INSERT 사이에 카테고리가 삭제되면 FK 23503으로 500, 드문 경합이라 처리 안 함.
  const id = await insertSchedule(pool, userId, {
    categoryId,
    title: input.title,
    memo: input.memo ?? null,
    startAt: period.startAt,
    endAt: period.endAt,
    isAllDay: period.isAllDay,
    timeZone,
    recurrenceFrequency: input.recurrence?.frequency ?? null,
    recurrenceUntil,
  });
  return getSchedule(userId, id);
}

export async function updateSchedule(
  userId: string,
  timeZone: string,
  scheduleId: string,
  input: UpdateScheduleInput,
): Promise<ScheduleDto> {
  const existing = await findWritable(userId, scheduleId);
  const periodSent = PERIOD_KEYS.some((k) => input[k] !== undefined);
  const recurrenceSent = input.recurrence !== undefined;

  const frequency = recurrenceSent
    ? (input.recurrence?.frequency ?? null)
    : existing.recurrenceFrequency;
  const until = !frequency
    ? null
    : recurrenceSent
      ? (input.recurrence?.until ?? null)
      : existing.recurrenceUntil;

  // 기간을 보냈으면 요청 기간+X-Timezone, 아니면 기존 값으로 검증한다(EQ-01).
  const period = okPeriod(
    toPeriod(
      periodSent
        ? {
            ...input,
            startDate: input.startDate!,
            endDate: input.endDate!,
            timeZone,
            recurrenceUntil: until,
          }
        : {
            ...toLocalPeriod(existing),
            isAllDay: existing.isAllDay,
            timeZone: existing.timeZone,
            recurrenceUntil: until,
          },
    ),
  );

  const patch: SchedulePatch = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.memo !== undefined) patch.memo = input.memo;
  if (input.isCompleted !== undefined) patch.isCompleted = input.isCompleted;
  if (input.categoryId !== undefined) {
    patch.categoryId = await categoryOrThrow(userId, input.categoryId);
  }
  if (periodSent) {
    patch.startAt = period.startAt;
    patch.endAt = period.endAt;
    patch.isAllDay = period.isAllDay;
    patch.timeZone = timeZone;
  }
  if (recurrenceSent) {
    patch.recurrenceFrequency = frequency;
    patch.recurrenceUntil = until;
  }

  if (!(await updateOwnSchedule(pool, userId, scheduleId, patch))) {
    throw new AppError('SCHEDULE_NOT_FOUND');
  }
  return getSchedule(userId, scheduleId);
}

export async function deleteSchedule(userId: string, scheduleId: string): Promise<void> {
  await findWritable(userId, scheduleId);
  if (!(await deleteOwnSchedule(pool, userId, scheduleId))) {
    throw new AppError('SCHEDULE_NOT_FOUND');
  }
}

export async function listSchedules(
  userId: string,
  timeZone: string,
  q: ListQuery,
): Promise<ScheduleDto[]> {
  const now = new Date();
  const filter = { statuses: q.status, categoryIds: q.categoryId, sharerIds: q.sharerId };
  // BR-47: from·to 둘 다 포함, 기간 안에 회차가 하나라도 있는 일정. 길이 상한 없음.
  let range: { from: Date; to: Date } | null = null;
  if (q.from !== undefined && q.to !== undefined) {
    const r = toRange(q.from, q.to, timeZone, { toInclusive: true, maxDays: Infinity });
    if (!r.ok) {
      throw new AppError(
        'VALIDATION_ERROR',
        r.reason === 'RANGE_EMPTY'
          ? '종료일은 시작일보다 빠를 수 없습니다.'
          : RANGE_MESSAGES[r.reason],
      );
    }
    range = r;
  }
  const rows = await findVisibleSchedules(
    pool,
    userId,
    range ? { from: range.from, to: range.to } : {},
  );
  const items = rows
    .filter((r) => !range || hasOccurrenceIn(r, range.from, range.to))
    .map((r) => toScheduleDto(r, now))
    .filter((s) => matchesFilter(s, filter));
  return sortSchedules(items, q.sort, q.order);
}

// 회원 탈퇴 전용(BR-45): 일정 → 카테고리(기본 포함) 순으로 지운다.
export async function deleteAllOwnedBy(tx: PoolClient, userId: string): Promise<void> {
  await deleteAllSchedulesOf(tx, userId);
  await deleteAllCategoriesOf(tx, userId);
}

export async function listOccurrences(
  userId: string,
  timeZone: string,
  q: OccurrenceQuery,
): Promise<OccurrenceDto[]> {
  const range = toRange(q.from, q.to, timeZone);
  if (!range.ok) throw new AppError('VALIDATION_ERROR', RANGE_MESSAGES[range.reason]);

  const now = new Date();
  const filter = { statuses: q.status, categoryIds: q.categoryId, sharerIds: q.sharerId };
  const rows = await findVisibleSchedules(pool, userId, { from: range.from, to: range.to });
  const result: OccurrenceDto[] = [];
  for (const row of rows) {
    const progressStatus = getProgressStatus(row, now);
    const category = { id: row.categoryId, name: row.categoryName };
    if (!matchesFilter({ progressStatus, category, owner: { id: row.ownerId } }, filter)) continue;
    for (const o of expandOccurrences(row, range.from, range.to)) {
      result.push({
        scheduleId: row.id,
        title: row.title,
        startAt: o.startAt,
        endAt: o.endAt,
        isAllDay: row.isAllDay,
        isRecurring: row.recurrenceFrequency !== null,
        progressStatus,
        isMine: row.isMine,
        owner: { id: row.ownerId, displayName: row.ownerDisplayName },
        category,
      });
    }
  }
  return result.sort(
    (a, b) =>
      a.startAt.getTime() - b.startAt.getTime() ||
      (a.scheduleId < b.scheduleId ? -1 : a.scheduleId > b.scheduleId ? 1 : 0),
  );
}

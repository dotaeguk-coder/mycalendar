import type { Queryable } from '../../db.ts';
import type { Frequency, ScheduleTiming } from '../../domain/period.ts';

export interface ScheduleRow extends ScheduleTiming {
  id: string;
  ownerId: string;
  ownerDisplayName: string;
  isMine: boolean;
  categoryId: string;
  categoryName: string;
  title: string;
  memo: string | null;
  isAllDay: boolean;
  isCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface VisibleScheduleQuery {
  scheduleId?: string;
  from?: Date;
  to?: Date;
}

// L-06: 열람 가능한 일정(내 일정 + 승인됨 공유의 공유 카테고리 일정)을 읽는 유일한 함수.
// 범위 조건(ERD Q1)은 반복 일정을 시작 조건으로만 거르고 회차 판정은 domain이 한다.
export async function findVisibleSchedules(
  db: Queryable,
  userId: string,
  q: VisibleScheduleQuery = {},
): Promise<ScheduleRow[]> {
  const { rows } = await db.query<ScheduleRow>(
    `SELECT s.id, s.owner_id AS "ownerId", u.display_name AS "ownerDisplayName",
            (s.owner_id = $1) AS "isMine", s.category_id AS "categoryId", c.name AS "categoryName",
            s.title, s.memo, s.start_at AS "startAt", s.end_at AS "endAt",
            s.is_all_day AS "isAllDay", s.time_zone AS "timeZone",
            s.recurrence_frequency AS "recurrenceFrequency",
            s.recurrence_until::text AS "recurrenceUntil",
            s.is_completed AS "isCompleted", s.created_at AS "createdAt", s.updated_at AS "updatedAt"
     FROM schedules s
     JOIN users u ON u.id = s.owner_id
     JOIN categories c ON c.id = s.category_id
     WHERE (s.owner_id = $1
            OR s.category_id IN (
              SELECT src.category_id
              FROM share_request_categories src
              JOIN share_requests sr ON sr.id = src.share_request_id
              WHERE sr.subscriber_id = $1 AND sr.status = 'APPROVED'))
       AND ($2::uuid IS NULL OR s.id = $2)
       AND ($4::timestamptz IS NULL OR s.start_at < $4)
       AND ($3::timestamptz IS NULL OR s.recurrence_frequency IS NOT NULL OR s.end_at >= $3)
     ORDER BY s.start_at, s.id`,
    [userId, q.scheduleId ?? null, q.from ?? null, q.to ?? null],
  );
  return rows;
}

export interface ScheduleWrite {
  categoryId: string;
  title: string;
  memo: string | null;
  startAt: Date;
  endAt: Date;
  isAllDay: boolean;
  timeZone: string;
  recurrenceFrequency: Frequency | null;
  recurrenceUntil: string | null;
}
export type SchedulePatch = Partial<ScheduleWrite & { isCompleted: boolean }>;

export async function insertSchedule(
  db: Queryable,
  userId: string,
  w: ScheduleWrite,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO schedules (owner_id, category_id, title, memo, start_at, end_at, is_all_day,
                            time_zone, recurrence_frequency, recurrence_until)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      userId,
      w.categoryId,
      w.title,
      w.memo,
      w.startAt,
      w.endAt,
      w.isAllDay,
      w.timeZone,
      w.recurrenceFrequency,
      w.recurrenceUntil,
    ],
  );
  return rows[0]!.id;
}

// S-08: SET 절의 컬럼명은 고정 맵에서만 나온다.
const COLUMNS: Record<keyof Required<SchedulePatch>, string> = {
  categoryId: 'category_id',
  title: 'title',
  memo: 'memo',
  startAt: 'start_at',
  endAt: 'end_at',
  isAllDay: 'is_all_day',
  timeZone: 'time_zone',
  recurrenceFrequency: 'recurrence_frequency',
  recurrenceUntil: 'recurrence_until',
  isCompleted: 'is_completed',
};

// L-05: owner_id 조건 필수. false = 내 일정이 아니거나 없음
export async function updateOwnSchedule(
  db: Queryable,
  userId: string,
  scheduleId: string,
  p: SchedulePatch,
): Promise<boolean> {
  const sets: string[] = [];
  const values: unknown[] = [userId, scheduleId];
  for (const key of Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]) {
    if (p[key] === undefined) continue;
    values.push(p[key]);
    sets.push(`${COLUMNS[key]} = $${values.length}`);
  }
  const { rowCount } = await db.query(
    `UPDATE schedules SET ${sets.join(', ')}, updated_at = now() WHERE id = $2 AND owner_id = $1`,
    values,
  );
  return rowCount === 1;
}

export async function deleteOwnSchedule(
  db: Queryable,
  userId: string,
  scheduleId: string,
): Promise<boolean> {
  const { rowCount } = await db.query(`DELETE FROM schedules WHERE id = $2 AND owner_id = $1`, [
    userId,
    scheduleId,
  ]);
  return rowCount === 1;
}

// 회원 탈퇴 전용(BR-45)
export async function deleteAllSchedulesOf(db: Queryable, userId: string): Promise<void> {
  await db.query(`DELETE FROM schedules WHERE owner_id = $1`, [userId]);
}

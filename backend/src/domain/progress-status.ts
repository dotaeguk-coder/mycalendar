import { toDate } from './period.ts';
import type { ScheduleTiming } from './period.ts';

export const PROGRESS_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE'] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

export function getProgressStatus(
  s: ScheduleTiming & { isCompleted: boolean },
  now: Date,
): ProgressStatus {
  // BR-29, BR-33: 완료 표시가 기간 판정보다 우선, 해제하면 기간으로 재판정
  if (s.isCompleted) return 'COMPLETED';

  // BR-34, PA-12: 반복은 종료일 다음 날 00:00에 OVERDUE, 무기한이면 OVERDUE 없음
  let end: Date | null = s.endAt;
  if (s.recurrenceFrequency) {
    end = s.recurrenceUntil
      ? toDate(Temporal.PlainDate.from(s.recurrenceUntil).add({ days: 1 }), s.timeZone)
      : null;
  }

  // BR-30
  if (now < s.startAt) return 'NOT_STARTED';
  // BR-32 (BR-31: now = 시작은 진행 중)
  if (end !== null && now >= end) return 'OVERDUE';
  return 'IN_PROGRESS';
}

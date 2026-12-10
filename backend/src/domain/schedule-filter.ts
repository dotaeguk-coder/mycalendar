import { PROGRESS_STATUSES } from './progress-status.ts';
import type { ProgressStatus } from './progress-status.ts';

export const SORT_KEYS = ['startAt', 'endAt', 'category', 'progressStatus'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** 빈 배열 = 그 항목은 거르지 않음 */
export interface ScheduleFilter {
  statuses: readonly ProgressStatus[];
  categoryIds: readonly string[];
  /** 일정 소유자 ID (BR-25) */
  sharerIds: readonly string[];
}

export interface Filterable {
  progressStatus: ProgressStatus;
  category: { id: string };
  owner: { id: string };
}

// BR-24, BR-25: 항목 안은 OR, 항목 간은 AND
export function matchesFilter(s: Filterable, f: ScheduleFilter): boolean {
  return (
    (f.statuses.length === 0 || f.statuses.includes(s.progressStatus)) &&
    (f.categoryIds.length === 0 || f.categoryIds.includes(s.category.id)) &&
    (f.sharerIds.length === 0 || f.sharerIds.includes(s.owner.id))
  );
}

export interface Sortable extends Filterable {
  id: string;
  startAt: Date;
  endAt: Date;
  category: { id: string; name: string };
}

// BR-27: 동률은 order와 무관하게 시작 일시 오름차순, 그다음 id
export function sortSchedules<T extends Sortable>(
  items: readonly T[],
  key: SortKey,
  order: SortOrder,
): T[] {
  const sign = order === 'asc' ? 1 : -1;
  const primary = (a: T, b: T): number => {
    switch (key) {
      case 'startAt':
        return a.startAt.getTime() - b.startAt.getTime();
      case 'endAt':
        return a.endAt.getTime() - b.endAt.getTime();
      case 'category':
        return a.category.name.localeCompare(b.category.name, 'ko');
      case 'progressStatus':
        return (
          PROGRESS_STATUSES.indexOf(a.progressStatus) - PROGRESS_STATUSES.indexOf(b.progressStatus)
        );
    }
  };
  return [...items].sort(
    (a, b) =>
      sign * primary(a, b) ||
      a.startAt.getTime() - b.startAt.getTime() ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { listSchedules } from '../../api/schedules.ts';
import type { Schedule, ScheduleListQuery } from '../../api/types.ts';
import { logger } from '../../lib/logger.ts';

export interface UseSchedules {
  status: 'loading' | 'error' | 'ready';
  schedules: Schedule[];
  reload(): void;
  replace(s: Schedule): void;
}

interface Result {
  token: string | null; // 이 결과가 속한 (쿼리, 재조회 횟수)
  status: 'error' | 'ready';
  schedules: Schedule[];
}

// 필터·정렬은 서버가 처리한다(BR-24, BR-27). 쿼리가 바뀌면 이전 요청을 취소하고 다시 조회한다.
export function useSchedules(query: ScheduleListQuery): UseSchedules {
  const [result, setResult] = useState<Result>({ token: null, status: 'ready', schedules: [] });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(query);
  const token = `${attempt}:${key}`;

  useEffect(() => {
    const q = JSON.parse(key) as ScheduleListQuery;
    const controller = new AbortController();
    logger.debug('schedule list query', {
      statusCount: q.status.length,
      categoryCount: q.categoryId.length,
      sharerCount: q.sharerId.length,
      hasPeriod: q.from !== undefined,
      sort: q.sort,
      order: q.order,
    });
    listSchedules(q, controller.signal).then(
      (schedules) => setResult({ token: `${attempt}:${key}`, status: 'ready', schedules }),
      (err: unknown) => {
        if (controller.signal.aborted) return;
        const apiErr = err instanceof ApiError ? err : null;
        logger.warn('schedule list load failed', { status: apiErr?.status, code: apiErr?.code });
        setResult((r) => ({ ...r, token: `${attempt}:${key}`, status: 'error' }));
      },
    );
    return () => controller.abort();
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const replace = useCallback(
    (next: Schedule) =>
      setResult((r) => ({
        ...r,
        schedules: r.schedules.map((x) => (x.id === next.id ? next : x)),
      })),
    [],
  );
  return {
    status: result.token === token ? result.status : 'loading',
    schedules: result.schedules,
    reload,
    replace,
  };
}

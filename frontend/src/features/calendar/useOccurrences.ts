import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { listOccurrences } from '../../api/occurrences.ts';
import type { Occurrence, OccurrenceFilter } from '../../api/types.ts';
import { logger } from '../../lib/logger.ts';

export interface UseOccurrences {
  status: 'loading' | 'error' | 'ready';
  occurrences: Occurrence[];
  reload(): void;
}

type Result = { key: string; attempt: number; error: boolean; occurrences: Occurrence[] };

// 결과를 `${from}/${to}/${filter}` 키로 저장하고, 현재 키·시도와 다르면 loading으로 본다(범위 변경 시 이전 데이터 즉시 제거).
export function useOccurrences(
  from: string,
  to: string,
  filter: OccurrenceFilter = {},
): UseOccurrences {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const filterKey = JSON.stringify(filter);
  const key = `${from}/${to}/${filterKey}`;

  useEffect(() => {
    const controller = new AbortController();
    listOccurrences(from, to, JSON.parse(filterKey) as OccurrenceFilter, controller.signal).then(
      (occurrences) => {
        if (controller.signal.aborted) return;
        const f = JSON.parse(filterKey) as OccurrenceFilter;
        logger.debug('occurrences loaded', {
          from,
          to,
          count: occurrences.length,
          categoryCount: f.categoryId?.length ?? 0,
          sharerCount: f.sharerId?.length ?? 0,
        });
        setResult({ key, attempt, error: false, occurrences });
      },
      (err: unknown) => {
        if (controller.signal.aborted) return;
        const apiErr = err instanceof ApiError ? err : null;
        logger.warn('occurrences load failed', {
          status: apiErr?.status,
          code: apiErr?.code,
          from,
          to,
        });
        setResult({ key, attempt, error: true, occurrences: [] });
      },
    );
    return () => controller.abort();
  }, [from, to, filterKey, key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current =
    result !== null && result.key === key && result.attempt === attempt ? result : null;
  return {
    status: current === null ? 'loading' : current.error ? 'error' : 'ready',
    occurrences: current?.occurrences ?? [],
    reload,
  };
}

import { useCallback, useEffect, useState } from 'react';
import { listCategories } from '../../api/categories.ts';
import type { Category } from '../../api/types.ts';
import { logger } from '../../lib/logger.ts';

export interface UseCategories {
  status: 'loading' | 'error' | 'ready';
  categories: Category[];
  reload(): void;
}

// 첫 로드만 'loading'. reload는 기존 목록을 유지한 채 재조회하고 실패하면 'error'.
export function useCategories(): UseCategories {
  const [state, setState] = useState<Pick<UseCategories, 'status' | 'categories'>>({
    status: 'loading',
    categories: [],
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listCategories(controller.signal).then(
      (categories) => setState({ status: 'ready', categories }),
      (err: unknown) => {
        if (controller.signal.aborted) return;
        logger.warn('category load failed', { status: (err as { status?: number }).status });
        setState((s) => ({ ...s, status: 'error' }));
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

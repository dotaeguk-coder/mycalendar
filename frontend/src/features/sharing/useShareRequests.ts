import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { listShareRequests } from '../../api/shareRequests.ts';
import type { ShareRequest } from '../../api/types.ts';
import { logger } from '../../lib/logger.ts';

export interface UseShareRequests {
  status: 'loading' | 'error' | 'ready';
  requests: ShareRequest[];
  reload(): void;
}

// 첫 로드만 'loading'. reload는 기존 목록을 유지한 채 재조회하고 실패하면 'error'.
export function useShareRequests(): UseShareRequests {
  const [state, setState] = useState<Pick<UseShareRequests, 'status' | 'requests'>>({
    status: 'loading',
    requests: [],
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listShareRequests(controller.signal).then(
      (requests) => setState({ status: 'ready', requests }),
      (err: unknown) => {
        if (controller.signal.aborted) return;
        const apiErr = err instanceof ApiError ? err : null;
        logger.warn('share request load failed', { status: apiErr?.status, code: apiErr?.code });
        setState((s) => ({ ...s, status: 'error' }));
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

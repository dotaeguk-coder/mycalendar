import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { ApiError } from '../../api/client.ts';
import { listShareRequests } from '../../api/shareRequests.ts';
import { logger } from '../../lib/logger.ts';
import { isReceived } from './groupShareRequests.ts';

// 헤더 배지용(WF-00). 화면 이동 때마다 조회하고, 실패하면 이전 값을 유지한다.
export function useReceivedRequestCount(): { count: number; setCount(n: number): void } {
  const [count, setCount] = useState(0);
  const { pathname } = useLocation();

  useEffect(() => {
    const controller = new AbortController();
    listShareRequests(controller.signal).then(
      (list) => {
        const n = list.filter(isReceived).length;
        logger.debug('received count', { count: n });
        setCount(n);
      },
      (err: unknown) => {
        if (controller.signal.aborted) return;
        const apiErr = err instanceof ApiError ? err : null;
        logger.warn('received count load failed', { status: apiErr?.status, code: apiErr?.code });
      },
    );
    return () => controller.abort();
  }, [pathname]);

  return { count, setCount };
}

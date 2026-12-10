import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { getSchedule } from '../../api/schedules.ts';
import type { Schedule } from '../../api/types.ts';
import { logger } from '../../lib/logger.ts';

export type ScheduleLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'forbidden' }
  | { status: 'ready'; schedule: Schedule };

// 404·403·400(잘못된 ID)은 "볼 수 없는 일정", 그 밖은 재시도 가능한 오류로 본다.
export function useSchedule(scheduleId: string | undefined) {
  const [load, setLoad] = useState<ScheduleLoad>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!scheduleId) return;
    const controller = new AbortController();
    getSchedule(scheduleId, controller.signal).then(
      (schedule) => setLoad({ status: 'ready', schedule }),
      (err: unknown) => {
        if (controller.signal.aborted) return;
        const apiErr = err instanceof ApiError ? err : null;
        logger.warn('schedule load failed', { status: apiErr?.status, code: apiErr?.code });
        const gone =
          apiErr !== null &&
          (apiErr.status === 404 || apiErr.status === 403 || apiErr.code === 'VALIDATION_ERROR');
        setLoad({ status: gone ? 'forbidden' : 'error' });
      },
    );
    return () => controller.abort();
  }, [scheduleId, attempt]);

  const reload = useCallback(() => {
    setLoad({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  const replace = useCallback((schedule: Schedule) => setLoad({ status: 'ready', schedule }), []);
  return { load, reload, replace };
}

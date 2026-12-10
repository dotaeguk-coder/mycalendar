import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError } from '../api/client.ts';
import { createSchedule, deleteSchedule, updateSchedule } from '../api/schedules.ts';
import type { ScheduleCreateRequest } from '../api/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ErrorState } from '../components/ErrorState.tsx';
import { SheetFrame } from '../components/SheetFrame.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { useToast } from '../components/Toast.tsx';
import { useCategories } from '../features/categories/index.ts';
import { ScheduleForm } from '../features/schedules/index.ts';
import { useReturnTo } from '../features/schedules/useReturnTo.ts';
import { useSchedule } from '../features/schedules/useSchedule.ts';
import { formatDate } from '../lib/datetime.ts';
import { MESSAGES } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function ScheduleFormPage() {
  const { scheduleId } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const from = useReturnTo();
  const { showToast } = useToast();
  const cats = useCategories();
  const { load, reload } = useSchedule(scheduleId);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const retry = () => {
    reload();
    cats.reload();
  };

  const close = () => navigate(from);
  const editing = scheduleId !== undefined;
  const title = editing ? MESSAGES.SCHEDULE_EDIT : MESSAGES.SCHEDULE_NEW;
  const requested = search.get('date');
  const initialDate =
    requested && DATE_PATTERN.test(requested) ? requested : formatDate(new Date());

  if (
    editing &&
    (load.status === 'forbidden' || (load.status === 'ready' && !load.schedule.isMine))
  ) {
    return (
      <SheetFrame title={title} onClose={close}>
        <ErrorState kind="forbidden" message={MESSAGES.SCHEDULE_UNAVAILABLE} />
      </SheetFrame>
    );
  }
  if (cats.status === 'error' || (editing && load.status === 'error')) {
    return (
      <SheetFrame title={title} onClose={close}>
        <ErrorState onRetry={retry} />
      </SheetFrame>
    );
  }
  if (cats.status === 'loading' || (editing && load.status !== 'ready')) {
    return (
      <SheetFrame onClose={close}>
        <Skeleton />
      </SheetFrame>
    );
  }

  const schedule = load.status === 'ready' && load.schedule.isMine ? load.schedule : undefined;
  const onSubmit = async (body: ScheduleCreateRequest) => {
    if (scheduleId) await updateSchedule(scheduleId, body);
    else await createSchedule(body);
    showToast(MESSAGES.SCHEDULE_SAVED);
    navigate(from);
  };
  const onConfirmDelete = async () => {
    setConfirmDelete(false);
    if (!scheduleId) return;
    try {
      await deleteSchedule(scheduleId);
      showToast(MESSAGES.SCHEDULE_DELETED);
      navigate(from);
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      logger.warn('schedule action failed', {
        action: 'delete',
        status: apiErr?.status,
        code: apiErr?.code,
      });
      showToast(apiErr?.message ?? MESSAGES.UNKNOWN_ERROR);
    }
  };

  return (
    <>
      <ScheduleForm
        schedule={schedule}
        initialDate={initialDate}
        categories={cats.categories.filter((c) => c.isMine)}
        onSubmit={onSubmit}
        onClose={close}
        onDelete={schedule ? () => setConfirmDelete(true) : undefined}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={MESSAGES.SCHEDULE_DELETE_TITLE}
        description={schedule?.recurrence ? MESSAGES.SCHEDULE_DELETE_RECURRING : undefined}
        confirmLabel={MESSAGES.DELETE}
        danger
        onConfirm={onConfirmDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}

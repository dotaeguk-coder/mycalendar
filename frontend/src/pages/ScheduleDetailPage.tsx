import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { listCategories } from '../api/categories.ts';
import { ApiError } from '../api/client.ts';
import { deleteSchedule, updateSchedule } from '../api/schedules.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ErrorState } from '../components/ErrorState.tsx';
import { SheetFrame } from '../components/SheetFrame.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { useToast } from '../components/Toast.tsx';
import { ProgressBadge } from '../features/schedules/index.ts';
import { useReturnTo } from '../features/schedules/useReturnTo.ts';
import { useSchedule } from '../features/schedules/useSchedule.ts';
import { formatPeriod } from '../lib/datetime.ts';
import { MESSAGES, SHARE_ROLE_LABEL, recurrenceText } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import { sharerColorVar } from '../lib/sharerColor.ts';
import buttons from '../styles/buttons.module.css';
import sheet from '../styles/sheet.module.css';
import styles from './ScheduleDetailPage.module.css';

export function ScheduleDetailPage() {
  const { scheduleId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const from = useReturnTo();
  const { showToast } = useToast();
  const { load, reload, replace } = useSchedule(scheduleId);
  const [sharerIds, setSharerIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const schedule = load.status === 'ready' ? load.schedule : null;
  const isShared = schedule !== null && !schedule.isMine;

  // 공유자 색(BR-28)은 내가 구독 중인 공유자 전체 목록의 정렬 위치로 정해진다.
  useEffect(() => {
    if (!isShared) return;
    const controller = new AbortController();
    listCategories(controller.signal).then(
      (cats) => setSharerIds(cats.filter((c) => !c.isMine).map((c) => c.owner.id)),
      (err: unknown) => {
        if (controller.signal.aborted) return;
        logger.warn('sharer list load failed', {
          status: err instanceof ApiError ? err.status : undefined,
        });
      },
    );
    return () => controller.abort();
  }, [isShared]);

  const close = () => navigate(from);
  const frame = (body: React.ReactNode, loading = false) => (
    <SheetFrame title={loading ? undefined : MESSAGES.SCHEDULE_DETAIL} onClose={close}>
      {body}
    </SheetFrame>
  );

  if (load.status === 'loading') return frame(<Skeleton />, true);
  if (load.status === 'forbidden') {
    return frame(<ErrorState kind="forbidden" message={MESSAGES.SCHEDULE_UNAVAILABLE} />);
  }
  if (load.status === 'error') return frame(<ErrorState onRetry={reload} />);

  const s = load.schedule;
  const fail = (action: string, err: unknown) => {
    const apiErr = err instanceof ApiError ? err : null;
    logger.warn('schedule action failed', { action, status: apiErr?.status, code: apiErr?.code });
    setActionError(apiErr?.message ?? MESSAGES.UNKNOWN_ERROR);
  };

  const toggle = async () => {
    setBusy(true);
    setActionError(null);
    try {
      replace(await updateSchedule(s.id, { isCompleted: !s.isCompleted }));
    } catch (err) {
      fail('complete', err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    setActionError(null);
    try {
      await deleteSchedule(s.id);
      showToast(MESSAGES.SCHEDULE_DELETED);
      navigate(from);
    } catch (err) {
      fail('delete', err);
    }
  };

  const footer = s.isMine && (
    <>
      <button type="button" className={buttons.outlined} disabled={busy} onClick={toggle}>
        {s.isCompleted ? MESSAGES.UNCOMPLETE : MESSAGES.COMPLETE}
      </button>
      <span className={sheet.spacer} />
      <button
        type="button"
        className={buttons.outlined}
        onClick={() =>
          navigate(`/schedules/${encodeURIComponent(s.id)}/edit`, {
            state: location.state ?? { from },
          })
        }
      >
        {MESSAGES.EDIT}
      </button>
      <button type="button" className={buttons.danger} onClick={() => setConfirmDelete(true)}>
        {MESSAGES.DELETE}
      </button>
    </>
  );

  return (
    <>
      <SheetFrame title={MESSAGES.SCHEDULE_DETAIL} onClose={close} footer={footer}>
        {actionError && (
          <p className={sheet.error} role="alert">
            {actionError}
          </p>
        )}
        <div className={styles.head}>
          {s.isMine && (
            <span className={styles.icon} aria-hidden="true">
              {Array.from(s.category.name)[0]}
            </span>
          )}
          <h2 className={styles.title}>
            {s.title}
            {s.recurrence && <span aria-hidden="true"> ↻</span>}
          </h2>
          <ProgressBadge status={s.progressStatus} />
          {!s.isMine && <span className={styles.chip}>{MESSAGES.READ_ONLY}</span>}
        </div>
        <dl className={styles.list}>
          <div>
            <dt>{MESSAGES.PERIOD}</dt>
            <dd>{formatPeriod(s)}</dd>
          </div>
          <div>
            <dt>{MESSAGES.CATEGORY}</dt>
            <dd>{s.category.name}</dd>
          </div>
          {!s.isMine && (
            <div>
              <dt>{SHARE_ROLE_LABEL.SHARER}</dt>
              <dd>
                <span className={styles.chip}>
                  {sharerIds && (
                    <span
                      className={styles.dot}
                      data-testid="sharer-dot"
                      style={{ background: sharerColorVar(s.owner.id, sharerIds) }}
                    />
                  )}
                  {s.owner.displayName}
                </span>
              </dd>
            </div>
          )}
          {s.recurrence && (
            <div>
              <dt>{MESSAGES.RECURRENCE}</dt>
              <dd>{recurrenceText(s.recurrence)}</dd>
            </div>
          )}
          <div>
            <dt>{MESSAGES.MEMO}</dt>
            <dd className={styles.memo}>{s.memo ?? MESSAGES.NO_MEMO}</dd>
          </div>
        </dl>
        {s.isMine && s.recurrence && (
          <p className={sheet.notice}>{MESSAGES.RECURRING_ACTION_NOTICE}</p>
        )}
      </SheetFrame>
      <ConfirmDialog
        open={confirmDelete}
        title={MESSAGES.SCHEDULE_DELETE_TITLE}
        description={s.recurrence ? MESSAGES.SCHEDULE_DELETE_RECURRING : undefined}
        confirmLabel={MESSAGES.DELETE}
        danger
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}

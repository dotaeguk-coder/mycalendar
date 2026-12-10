import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { ApiError } from '../api/client.ts';
import { updateSchedule } from '../api/schedules.ts';
import type { ProgressStatus, Schedule, ScheduleSort, SortOrder } from '../api/types.ts';
import { ErrorState } from '../components/ErrorState.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { useToast } from '../components/Toast.tsx';
import { useAuth } from '../features/auth/index.ts';
import { useCategories } from '../features/categories/index.ts';
import {
  ProgressBadge,
  ScheduleFilterPanel,
  checkedQuery,
  periodQuery,
  sharerOptions,
  useSchedules,
} from '../features/schedules/index.ts';
import { formatPeriod } from '../lib/datetime.ts';
import { MESSAGES, SCHEDULE_SORT_LABEL, SORT_ORDER_LABEL } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import { sharerColorVar } from '../lib/sharerColor.ts';
import buttons from '../styles/buttons.module.css';
import form from '../styles/form.module.css';
import styles from './ScheduleListPage.module.css';

const SORTS = Object.keys(SCHEDULE_SORT_LABEL) as ScheduleSort[];
const ORDERS = Object.keys(SORT_ORDER_LABEL) as SortOrder[];

export function ScheduleListPage() {
  const location = useLocation();
  const { showToast } = useToast();
  const [status, setStatus] = useState<ProgressStatus[]>([]);
  const [categoryId, setCategoryId] = useState<string[]>([]);
  const [sort, setSort] = useState<ScheduleSort>('startAt');
  const [order, setOrder] = useState<SortOrder>('asc');
  const [toggling, setToggling] = useState<string[]>([]);
  const [sharerOff, setSharerOff] = useState<string[]>([]);
  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');
  const { user } = useAuth();
  const categories = useCategories();
  const sharers = useMemo(
    () => sharerOptions(user, categories.categories),
    [user, categories.categories],
  );
  const sq = checkedQuery(
    sharers.map((o) => o.id),
    sharerOff,
  );
  // 목록을 그대로 두고 서버가 계산한다. 종료일이 시작일보다 빠르면 기간은 보내지 않는다.
  const list = useSchedules({
    status,
    categoryId,
    sharerId: sq.ids,
    ...(periodQuery(periodFrom, periodTo) ?? {}),
    sort,
    order,
  });

  const from = { from: location.pathname + location.search };
  const filterCount =
    status.length + categoryId.length + sharerOff.length + (periodFrom || periodTo ? 1 : 0);
  const hasFilter = filterCount > 0;
  const reset = () => {
    setStatus([]);
    setCategoryId([]);
    setSharerOff([]);
    setPeriodFrom('');
    setPeriodTo('');
  };
  const shown = sq.none ? [] : list.schedules;
  const sharerIds = categories.categories.filter((c) => !c.isMine).map((c) => c.owner.id);

  // 낙관적으로 체크를 바꾸고, 응답으로 교체한다. 실패하면 원상 복구(재조회 없음).
  const toggleComplete = async (s: Schedule) => {
    setToggling((ids) => [...ids, s.id]);
    list.replace({ ...s, isCompleted: !s.isCompleted });
    try {
      list.replace(await updateSchedule(s.id, { isCompleted: !s.isCompleted }));
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      logger.warn('schedule action failed', {
        action: 'toggle-complete',
        status: apiErr?.status,
        code: apiErr?.code,
      });
      list.replace(s);
      showToast(MESSAGES.COMPLETE_TOGGLE_FAILED);
    } finally {
      setToggling((ids) => ids.filter((id) => id !== s.id));
    }
  };

  return (
    <section className={styles.page}>
      <div className={styles.head}>
        <h1 className={styles.title}>{MESSAGES.LIST_TITLE}</h1>
        <Link to="/schedules/new" state={from} className={buttons.primary}>
          <span aria-hidden="true">+ </span>
          {MESSAGES.SCHEDULE_NEW}
        </Link>
      </div>
      <div className={styles.layout}>
        <ScheduleFilterPanel
          status={status}
          categoryId={categoryId}
          categories={categories.categories}
          categoriesStatus={categories.status}
          onRetryCategories={categories.reload}
          sharers={sharers}
          sharerId={sq.checked}
          period={{ from: periodFrom, to: periodTo }}
          count={filterCount}
          onChange={(patch) => {
            if (patch.status) setStatus(patch.status);
            if (patch.categoryId) setCategoryId(patch.categoryId);
            if (patch.sharerId)
              setSharerOff(sharers.map((o) => o.id).filter((id) => !patch.sharerId?.includes(id)));
            if (patch.from !== undefined) setPeriodFrom(patch.from);
            if (patch.to !== undefined) setPeriodTo(patch.to);
          }}
          onReset={reset}
        />
        <div className={styles.main}>
          <div className={styles.sort}>
            <label className={styles.sortField}>
              <span>{MESSAGES.SORT_BY}</span>
              <select
                className={form.input}
                value={sort}
                onChange={(e) => setSort(e.target.value as ScheduleSort)}
              >
                {SORTS.map((v) => (
                  <option key={v} value={v}>
                    {SCHEDULE_SORT_LABEL[v]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.sortField}>
              <span>{MESSAGES.SORT_ORDER}</span>
              <select
                className={form.input}
                value={order}
                onChange={(e) => setOrder(e.target.value as SortOrder)}
              >
                {ORDERS.map((v) => (
                  <option key={v} value={v}>
                    {SORT_ORDER_LABEL[v]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!sq.none && list.status === 'loading' && <Skeleton lines={5} />}
          {!sq.none && list.status === 'error' && <ErrorState onRetry={list.reload} />}
          {(sq.none || list.status === 'ready') && shown.length === 0 && (
            <div className={styles.empty}>
              <p>{hasFilter ? MESSAGES.EMPTY_FILTERED : MESSAGES.EMPTY_SCHEDULES}</p>
              {hasFilter ? (
                <button type="button" className={buttons.outlined} onClick={reset}>
                  {MESSAGES.FILTER_RESET}
                </button>
              ) : (
                <Link to="/schedules/new" state={from} className={buttons.outlined}>
                  {MESSAGES.SCHEDULE_NEW}
                </Link>
              )}
            </div>
          )}
          {shown.length > 0 && list.status === 'ready' && (
            <ul className={styles.list} aria-label={MESSAGES.LIST_TITLE}>
              {shown.map((s) => (
                <li key={s.id} className={styles.row}>
                  {s.isMine ? (
                    <input
                      type="checkbox"
                      className={styles.check}
                      aria-label={`${s.title} ${MESSAGES.LIST_COMPLETE_CHECK}`}
                      checked={s.isCompleted}
                      disabled={toggling.includes(s.id)}
                      onChange={() => void toggleComplete(s)}
                    />
                  ) : (
                    <span />
                  )}
                  {s.isMine ? (
                    <span className={styles.icon} aria-hidden="true">
                      {Array.from(s.category.name)[0]}
                    </span>
                  ) : (
                    <span className={styles.chips}>
                      <span className={styles.chip}>
                        {categories.status === 'ready' && (
                          <span
                            className={styles.dot}
                            data-testid="sharer-dot"
                            style={{ background: sharerColorVar(s.owner.id, sharerIds) }}
                          />
                        )}
                        {s.owner.displayName}
                      </span>
                      <span className={`${styles.chip} ${styles.readOnly}`}>
                        {MESSAGES.READ_ONLY}
                      </span>
                    </span>
                  )}
                  <Link
                    className={styles.link}
                    to={`/schedules/${encodeURIComponent(s.id)}`}
                    state={from}
                  >
                    <span className={styles.name}>
                      {s.title}
                      {s.recurrence && (
                        <>
                          {' '}
                          <span role="img" aria-label={MESSAGES.RECURRENCE}>
                            ↻
                          </span>
                        </>
                      )}
                    </span>
                    <span className={styles.period}>{formatPeriod(s)}</span>
                    <span className={styles.category}>{s.category.name}</span>
                    <ProgressBadge status={s.progressStatus} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

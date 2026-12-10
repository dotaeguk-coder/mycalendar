import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../api/client.ts';
import { ErrorState } from '../components/ErrorState.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { useToast } from '../components/Toast.tsx';
import { useAuth } from '../features/auth/index.ts';
import { CalendarView } from '../features/calendar/index.ts';
// 아래는 index를 거치지 않고 파일 경로로 직접 import한다(index는 CalendarView만 노출, App 테스트가 그 mock에 의존).
import {
  addDays,
  itemsOn,
  parseDate,
  parseMonth,
  shiftView,
  sharersOf,
  toCalendarItems,
  viewRange,
  type CalendarMove,
  type CalendarViewMode,
} from '../features/calendar/calendarModel.ts';
import { DayScheduleSheet } from '../features/calendar/DayScheduleSheet.tsx';
import marks from '../features/calendar/marks.module.css';
import { moveSchedule } from '../features/calendar/moveSchedule.ts';
import { MonthGrid } from '../features/calendar/MonthGrid.tsx';
import { useIsMobile } from '../features/calendar/useIsMobile.ts';
import { useOccurrences } from '../features/calendar/useOccurrences.ts';
import { useCategories } from '../features/categories/useCategories.ts';
import { ScheduleFilterPanel, checkedQuery, sharerOptions } from '../features/schedules/index.ts';
import { formatDate } from '../lib/datetime.ts';
import { CALENDAR_VIEW_LABEL, MESSAGES, dayTitle, monthTitle, weekTitle } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import { sharerColorVar } from '../lib/sharerColor.ts';
import buttons from '../styles/buttons.module.css';
import styles from './CalendarPage.module.css';

const NAV_LABEL = {
  month: [MESSAGES.PREV_MONTH, MESSAGES.NEXT_MONTH],
  week: [MESSAGES.PREV_WEEK, MESSAGES.NEXT_WEEK],
  day: [MESSAGES.PREV_DAY, MESSAGES.NEXT_DAY],
} as const;

export function CalendarPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const isMobile = useIsMobile();
  const today = formatDate(new Date());
  const month = parseMonth(params.get('month'), today.slice(0, 7));
  const requested = params.get('view');
  // 모바일은 주뷰 대신 일뷰(RS-03)
  const view: CalendarViewMode =
    requested === 'day' || (requested === 'week' && isMobile)
      ? 'day'
      : requested === 'week'
        ? 'week'
        : 'month';
  const paramDate = parseDate(params.get('date'));
  const date =
    view === 'month'
      ? paramDate !== null && paramDate.slice(0, 7) === month
        ? paramDate
        : month === today.slice(0, 7)
          ? today
          : `${month}-01`
      : (paramDate ?? today);
  const from =
    view === 'month' ? `/calendar?month=${month}` : `/calendar?view=${view}&date=${date}`;
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [categoryOff, setCategoryOff] = useState<string[]>([]);
  const [sharerOff, setSharerOff] = useState<string[]>([]);

  const { categories, status: categoriesStatus, reload: reloadCategories } = useCategories();
  const sharerOpts = useMemo(() => sharerOptions(user, categories), [user, categories]);
  const cq = checkedQuery(
    categories.map((c) => c.id),
    categoryOff,
  );
  const sq = checkedQuery(
    sharerOpts.map((o) => o.id),
    sharerOff,
  );
  const none = cq.none || sq.none;

  const { from: rangeFrom, to: rangeTo } = viewRange(view, date);
  const { status, occurrences, reload } = useOccurrences(rangeFrom, rangeTo, {
    categoryId: cq.ids,
    sharerId: sq.ids,
  });
  const sharers = useMemo(() => sharersOf(categories, occurrences), [categories, occurrences]);
  const sharerIds = useMemo(() => sharers.map((s) => s.id), [sharers]);
  const items = useMemo(
    () => (none ? [] : toCalendarItems(occurrences, sharerIds)),
    [none, occurrences, sharerIds],
  );

  useEffect(() => {
    logger.debug('calendar view change', { view });
  }, [view]);

  // 월뷰 안의 이동은 ?month만, 뷰 전환은 기준일(?date)을 함께 유지한다.
  const go = (nextView: CalendarViewMode, nextDate: string, keepDate = false) => {
    setSheetDate(null);
    setParams(
      nextView === 'month'
        ? keepDate
          ? { month: nextDate.slice(0, 7), date: nextDate }
          : { month: nextDate.slice(0, 7) }
        : { view: nextView, date: nextDate },
      { replace: true },
    );
  };
  const openDetail = (id: string) =>
    navigate(`/schedules/${encodeURIComponent(id)}`, { state: { from } });
  const openCreate = (d: string) => navigate(`/schedules/new?date=${d}`, { state: { from } });
  const openSheet = (d: string) => {
    setSheetDate(d);
    if (d.slice(0, 7) !== month) setParams({ month: d.slice(0, 7) }, { replace: true });
  };
  const resetFilter = () => {
    setCategoryOff([]);
    setSharerOff([]);
  };
  const offOf = (all: string[], checked: string[]) => all.filter((id) => !checked.includes(id));

  // 이동 후 회차는 서버가 다시 계산한다(L-14). 실패하면 원위치로 되돌린다(AA-05).
  const onEventMove = async (move: CalendarMove) => {
    try {
      await moveSchedule(move.scheduleId, move.delta);
      logger.info('schedule moved', {
        recurring: move.isRecurring,
        days: move.delta.days,
        minutes: move.delta.minutes,
      });
      showToast(MESSAGES.SCHEDULE_MOVED);
      reload();
    } catch (err) {
      move.revert();
      const apiErr = err instanceof ApiError ? err : null;
      logger.warn('schedule move failed', {
        status: apiErr?.status,
        code: apiErr?.code,
        recurring: move.isRecurring,
      });
      showToast(apiErr?.message ?? MESSAGES.MOVE_FAILED);
    }
  };

  const title =
    view === 'month'
      ? monthTitle(date.slice(0, 7))
      : view === 'week'
        ? weekTitle(rangeFrom, addDays(rangeTo, -1))
        : dayTitle(date);
  const [prevLabel, nextLabel] = NAV_LABEL[view];
  const views: CalendarViewMode[] = isMobile ? ['month', 'day'] : ['month', 'week', 'day'];
  const empty = none || (status === 'ready' && occurrences.length === 0);

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <button type="button" className={buttons.outlined} onClick={() => go(view, today)}>
          {MESSAGES.TODAY}
        </button>
        <button
          type="button"
          className={buttons.icon}
          aria-label={prevLabel}
          onClick={() => go(view, shiftView(view, date, -1))}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          className={buttons.icon}
          aria-label={nextLabel}
          onClick={() => go(view, shiftView(view, date, 1))}
        >
          <span aria-hidden="true">›</span>
        </button>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.views} role="group" aria-label={MESSAGES.VIEW_SWITCH}>
          {views.map((v) => (
            <button
              key={v}
              type="button"
              className={`${buttons.outlined} ${styles.viewButton}`}
              aria-pressed={v === view}
              onClick={() => go(v, date, true)}
            >
              {CALENDAR_VIEW_LABEL[v]}
            </button>
          ))}
        </div>
        <Link
          to="/schedules/new"
          state={{ from }}
          className={`${buttons.primary} ${styles.create}`}
        >
          <span aria-hidden="true">+</span>
          <span className={styles.createText}> {MESSAGES.SCHEDULE_NEW}</span>
        </Link>
      </div>

      <div className={styles.layout}>
        <ScheduleFilterPanel
          categoryId={cq.checked}
          categories={categories}
          categoriesStatus={categoriesStatus}
          onRetryCategories={reloadCategories}
          sharers={sharerOpts}
          sharerId={sq.checked}
          count={categoryOff.length + sharerOff.length}
          onChange={(patch) => {
            if (patch.categoryId)
              setCategoryOff(
                offOf(
                  categories.map((c) => c.id),
                  patch.categoryId,
                ),
              );
            if (patch.sharerId)
              setSharerOff(
                offOf(
                  sharerOpts.map((o) => o.id),
                  patch.sharerId,
                ),
              );
          }}
          onReset={resetFilter}
        />
        <div className={styles.main}>
          <ul className={styles.legend} aria-label={MESSAGES.COLOR_LEGEND}>
            <li className={styles.legendItem}>
              <span
                data-testid="legend-mark"
                className={marks.dot}
                style={{ background: 'var(--ev-me)' }}
                aria-hidden="true"
              />
              {MESSAGES.ME}
            </li>
            {sharers.map((s) => (
              <li key={s.id} className={styles.legendItem}>
                <span
                  data-testid="legend-mark"
                  className={marks.diamond}
                  style={{ background: sharerColorVar(s.id, sharerIds) }}
                  aria-hidden="true"
                />
                {s.displayName}
              </li>
            ))}
          </ul>

          {status === 'loading' && !none && <Skeleton lines={1} />}
          {status === 'error' && !none && <ErrorState onRetry={reload} />}
          {empty && (
            <p className={styles.empty}>
              {view === 'month' ? MESSAGES.MONTH_EMPTY : MESSAGES.PERIOD_EMPTY}
            </p>
          )}

          {isMobile && view === 'month' ? (
            <MonthGrid
              month={date.slice(0, 7)}
              items={items}
              today={today}
              selectedDate={sheetDate}
              onSelectDate={setSheetDate}
            />
          ) : (
            <CalendarView
              view={view}
              date={date}
              items={items}
              onEventClick={openDetail}
              onDateClick={openCreate}
              onMoreClick={openSheet}
              onEventMove={isMobile ? undefined : (m) => void onEventMove(m)}
            />
          )}
        </div>
      </div>

      {sheetDate !== null && (
        <DayScheduleSheet
          date={sheetDate}
          items={itemsOn(items, sheetDate)}
          onSelect={openDetail}
          onCreate={openCreate}
          onClose={() => setSheetDate(null)}
        />
      )}
    </div>
  );
}
